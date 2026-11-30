<?php

namespace App\Controller;

use App\Entity\Skier;
use App\Form\GameType;
use App\Service\Campaign;
use App\Service\GameToken;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;

/**
 * One invitation link for everybody: fill in the game, get a link with the whole game in it.
 * Nothing is stored. "Aanpassen" opens the form with an existing token and keeps its id,
 * so the new link has the same scoreboard; the old link keeps working with the old look.
 */
class GameController extends AbstractController
{
    public function __construct(
        private readonly GameToken $games,
        private readonly Campaign $campaign,
    ) {
    }

    #[Route('/maak', name: 'game_new', methods: ['GET', 'POST'])]
    public function new(
        Request $request,
        #[Autowire(service: 'limiter.claim_submit')] RateLimiterFactoryInterface $claimLimiter,
    ): Response {
        if ($this->campaign->claimIsOver() || $this->campaign->isOver()) {
            return $this->noindex($this->render('claim/unavailable.html.twig', [
                'reason' => 'expired',
                'last_claim_day' => $this->campaign->lastClaimDay(),
            ], new Response('', Response::HTTP_GONE)));
        }

        $from = $this->games->decode($request->query->getString('van'));
        $form = $this->createForm(GameType::class, $from ?? [
            'primaryColor' => '#1D408E',
            'secondaryColor' => '#2F6444',
            'accentColor' => '#F6BA93',
            'message' => '',
            'skiers' => Skier::DEFAULTS,
        ]);
        $form->handleRequest($request);

        if ($form->isSubmitted()) {
            if (!$claimLimiter->create($request->getClientIp() ?? 'unknown')->consume()->isAccepted()) {
                $this->addFlash('error', 'Te veel pogingen. Probeer het over een kwartier opnieuw.');

                return $this->redirect($request->getUri());
            }

            if ($form->isValid()) {
                $token = $this->games->encode(['id' => $from['id'] ?? null] + $form->getData());

                return $this->redirectToRoute('game_done', ['token' => $token]);
            }
        }

        return $this->noindex($this->render('game/form.html.twig', [
            'form' => $form,
            'editing' => null !== $from,
            'logo' => $from['logo'] ?? null,
            'last_claim_day' => $this->campaign->lastClaimDay(),
        ], new Response('', $form->isSubmitted() ? Response::HTTP_UNPROCESSABLE_ENTITY : Response::HTTP_OK)));
    }

    #[Route('/maak/klaar/{token}', name: 'game_done', requirements: ['token' => GameToken::PATTERN], methods: ['GET'])]
    public function done(string $token): Response
    {
        if (null === $this->games->decode($token)) {
            throw $this->createNotFoundException();
        }

        return $this->noindex($this->render('game/done.html.twig', [
            'token' => $token,
            'can_edit' => !$this->campaign->claimIsOver(),
            'last_claim_day' => $this->campaign->lastClaimDay(),
        ]));
    }

    private function noindex(Response $response): Response
    {
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }
}
