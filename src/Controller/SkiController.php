<?php

namespace App\Controller;

use App\Entity\Client;
use App\Entity\Score;
use App\Repository\ClientRepository;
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
 * The game a client's colleagues play: a stored client game (/ski/{token}) or a stateless one
 * whose settings sit in the signed token (/spel/{token}). Unknown or tampered tokens, offline
 * clients and anything after the campaign all answer the same 404.
 */
class SkiController extends AbstractController
{
    /**
     * The game cannot score faster than this; anything above it was not played.
     * A bot that takes every gate in slope.js averages up to ~250 points a second.
     */
    private const MAX_POINTS_PER_SECOND = 500;

    public function __construct(
        private readonly ClientRepository $clients,
        private readonly ScoreRepository $scores,
        private readonly Campaign $campaign,
        private readonly GameToken $games,
        private readonly GameRepository $records,
    ) {
    }

    #[Route('/ski/{token}', name: 'ski_play', requirements: ['token' => '[a-z0-9]{12}'], methods: ['GET'])]
    public function play(string $token, Request $request, PlayerNames $names): Response
    {
        $client = $this->findLiveClient($token);
        $session = $request->getSession();

        // The server picks the name, once per visitor and game
        $nameKey = 'ski.'.$token.'.name';
        if (!$session->has($nameKey)) {
            $session->set($nameKey, $names->random());
        }
        $session->set('ski.'.$token.'.loaded_at', time());

        return $this->renderGame($client, $client, $session->get($nameKey), $this->generateUrl('ski_score', ['token' => $token]));
    }

    #[Route('/ski/{token}/score', name: 'ski_score', requirements: ['token' => '[a-z0-9]{12}'], methods: ['POST'])]
    public function score(string $token, Request $request, EntityManagerInterface $em, #[Autowire(service: 'limiter.score_submit')] RateLimiterFactoryInterface $scoreLimiter): JsonResponse
    {
        $client = $this->findLiveClient($token);
        $session = $request->getSession();

        return $this->saveScore($request, $em, $scoreLimiter, $client, $session->get('ski.'.$token.'.name'), $session->get('ski.'.$token.'.loaded_at'));
    }

    #[Route('/spel/{token}', name: 'game_play', requirements: ['token' => GameToken::PATTERN], methods: ['GET'])]
    public function playGame(string $token, Request $request, PlayerNames $names): Response
    {
        $game = $this->findLiveGame($token);
        // No session here: in an iframe on the client's site our cookie never comes back. A signed ticket does.
        // ponytail: a new random name on every page load; keep it in localStorage if players mind.
        $name = $names->random();
        $response = $this->renderGame($this->games->toClient($game), $game['id'], $name, $this->generateUrl('game_score', ['token' => $token]), $game['logo'], $this->games->ticket($game['id'], $name, time()));
        // Made to sit in an iframe on the client's site; a logo from their site must not learn our URL
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }

    #[Route('/spel/{token}/score', name: 'game_score', requirements: ['token' => GameToken::PATTERN], methods: ['POST'])]
    public function scoreGame(string $token, Request $request, EntityManagerInterface $em, #[Autowire(service: 'limiter.score_submit')] RateLimiterFactoryInterface $scoreLimiter): JsonResponse
    {
        $game = $this->findLiveGame($token);
        $ticket = $this->games->readTicket($game['id'], $request->getPayload()->get('ticket'));

        return $this->saveScore($request, $em, $scoreLimiter, $game['id'], $ticket['name'] ?? null, $ticket['loadedAt'] ?? null);
    }

    /** @param Client|string $board the stored client, or the id of a stateless game */
    private function renderGame(Client $client, Client|string $board, string $name, string $scoreUrl, ?string $logoUrl = null, ?string $ticket = null): Response
    {
        $response = $this->render('ski/play.html.twig', [
            'client' => $client,
            'logo_url' => $logoUrl,
            'ticket' => $ticket,
            'player_name' => $name,
            'score_url' => $scoreUrl,
            'top' => $this->scores->top($board),
            'preview' => false,
        ]);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    private function saveScore(Request $request, EntityManagerInterface $em, RateLimiterFactoryInterface $scoreLimiter, Client|string $board, mixed $name, mixed $loadedAt): JsonResponse
    {
        if (!\is_string($name) || !\is_int($loadedAt)) {
            return $this->json(['error' => 'Laad het spel opnieuw.'], Response::HTTP_BAD_REQUEST);
        }

        if (!$scoreLimiter->create($request->getClientIp() ?? 'unknown')->consume()->isAccepted()) {
            return $this->json(['error' => 'Even op adem komen. Probeer het zo meteen opnieuw.'], Response::HTTP_TOO_MANY_REQUESTS);
        }

        $points = $request->getPayload()->get('points');
        $maxPossible = (time() - $loadedAt + 1) * self::MAX_POINTS_PER_SECOND;
        if (!\is_int($points) || $points < 0 || $points > $maxPossible) {
            return $this->json(['error' => 'Deze score kunnen we niet aannemen.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $em->persist(new Score($board, $name, $points));
        $em->flush();

        return $this->json([
            'top' => array_map(static fn (Score $s) => [
                'name' => $s->getPlayerName(),
                'points' => $s->getPoints(),
                'me' => $s->getPlayerName() === $name,
            ], $this->scores->top($board)),
        ]);
    }

    private function findLiveClient(string $token): Client
    {
        $client = $this->clients->findOneBy(['token' => $token]);
        if (null === $client || !$client->isActive() || $this->campaign->isOver()) {
            throw $this->createNotFoundException();
        }

        return $client;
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
