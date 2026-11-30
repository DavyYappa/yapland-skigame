<?php

namespace App\Controller;

use App\Entity\Score;
use App\Repository\GameRepository;
use App\Repository\ScoreRepository;
use App\Service\Campaign;
use App\Service\GameToken;
use App\Service\PlayerNames;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;

/**
 * The game people play: its settings sit in the signed token (/spel/{token}). Tampered tokens,
 * games deleted in the admin and anything after the campaign all answer the same 404.
 */
#[Route('/spel/{token}', requirements: ['token' => GameToken::PATTERN])]
class SkiController extends AbstractController
{
    /**
     * The game cannot score faster than this; anything above it was not played.
     * A bot that takes every gate in slope.js averages up to ~250 points a second.
     */
    private const MAX_POINTS_PER_SECOND = 500;

    public function __construct(
        private readonly ScoreRepository $scores,
        private readonly Campaign $campaign,
        private readonly GameToken $games,
        private readonly GameRepository $records,
    ) {
    }

    #[Route('', name: 'game_play', methods: ['GET'])]
    public function play(string $token, PlayerNames $names): Response
    {
        $game = $this->findLiveGame($token);
        // No session here: in an iframe on the client's site our cookie never comes back. A signed ticket does.
        // ponytail: a new random name on every page load; keep it in localStorage if players mind.
        $name = $names->random();

        $response = $this->render('ski/play.html.twig', [
            'game' => $game + ['textOnPrimary' => GameToken::textOn($game['primaryColor'])],
            'ticket' => $this->games->ticket($game['id'], $name, time()),
            'player_name' => $name,
            'score_url' => $this->generateUrl('game_score', ['token' => $token]),
            'top' => $this->scores->top($game['id']),
        ]);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');
        // Made to sit in an iframe on the client's site; a logo from their site must not learn our URL
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }

    #[Route('/score', name: 'game_score', methods: ['POST'])]
    public function score(
        string $token,
        Request $request,
        EntityManagerInterface $em,
        #[Autowire(service: 'limiter.score_submit')] RateLimiterFactoryInterface $scoreLimiter,
    ): JsonResponse {
        $game = $this->findLiveGame($token);
        $ticket = $this->games->readTicket($game['id'], $request->getPayload()->get('ticket'));
        if (null === $ticket) {
            return $this->json(['error' => 'Laad het spel opnieuw.'], Response::HTTP_BAD_REQUEST);
        }

        if (!$scoreLimiter->create($request->getClientIp() ?? 'unknown')->consume()->isAccepted()) {
            return $this->json(['error' => 'Even op adem komen. Probeer het zo meteen opnieuw.'], Response::HTTP_TOO_MANY_REQUESTS);
        }

        $points = $request->getPayload()->get('points');
        $maxPossible = (time() - $ticket['loadedAt'] + 1) * self::MAX_POINTS_PER_SECOND;
        if (!\is_int($points) || $points < 0 || $points > $maxPossible) {
            return $this->json(['error' => 'Deze score kunnen we niet aannemen.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $em->persist(new Score($game['id'], $ticket['name'], $points));
        $em->flush();

        return $this->json([
            'top' => array_map(static fn (Score $s) => [
                'name' => $s->getPlayerName(),
                'points' => $s->getPoints(),
                'me' => $s->getPlayerName() === $ticket['name'],
            ], $this->scores->top($game['id'])),
        ]);
    }

    /** @return array{id: string, logo: ?string, primaryColor: string, secondaryColor: string, accentColor: string, message: string, skiers: list<array<string, string>>} */
    private function findLiveGame(string $token): array
    {
        $game = $this->games->decode($token);
        // No record: deleted in the admin (or wiped), so every link of that game stops
        if (null === $game || $this->campaign->isOver() || null === $this->records->find($game['id'])) {
            throw $this->createNotFoundException();
        }

        return $game;
    }
}
