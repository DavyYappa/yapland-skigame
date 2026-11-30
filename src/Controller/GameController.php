<?php

namespace App\Controller;

use App\Entity\Game;
use App\Entity\Skier;
use App\Form\GameType;
use App\Repository\GameRepository;
use App\Service\Campaign;
use App\Service\GameToken;
use Doctrine\ORM\EntityManagerInterface;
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
        private readonly GameRepository $records,
        private readonly Campaign $campaign,
    ) {
    }

    #[Route('/maak', name: 'game_new', methods: ['GET', 'POST'])]
    public function new(
        Request $request,
        EntityManagerInterface $em,
        #[Autowire(service: 'limiter.claim_submit')] RateLimiterFactoryInterface $claimLimiter,
        #[Autowire(service: 'limiter.game_create_ip')] RateLimiterFactoryInterface $createPerIp,
        #[Autowire(service: 'limiter.game_create_all')] RateLimiterFactoryInterface $createAll,
    ): Response {
        if ($this->campaign->claimIsOver() || $this->campaign->isOver()) {
            return $this->noindex($this->render('game/unavailable.html.twig', [
                'last_claim_day' => $this->campaign->lastClaimDay(),
            ], new Response('', Response::HTTP_GONE)));
        }

        $from = $this->games->decode($request->query->getString('van'));
        // A game the admin deleted cannot come back through its old link: that makes a new game
        $record = null !== $from ? $this->records->find($from['id']) : null;
        if (null === $record) {
            $from = null;
        }
        $form = $this->createForm(GameType::class, null !== $from ? ['company' => $record->getCompany()] + $from : [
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

            if ($form->isValid() && null === $record) {
                // Only new games count; editing your own game is never blocked by these
                if (!$createPerIp->create($request->getClientIp() ?? 'unknown')->consume()->isAccepted()) {
                    $this->addFlash('error', 'Vanaf dit netwerk zijn vandaag al genoeg spellen gemaakt. Probeer het morgen opnieuw.');

                    return $this->redirect($request->getUri());
                }
                if (!$createAll->create('all')->consume()->isAccepted()) {
                    $this->addFlash('error', 'Het is even heel druk. Probeer het over een uurtje opnieuw.');

                    return $this->redirect($request->getUri());
                }
            }

            if ($form->isValid()) {
                $data = $form->getData();
                $token = $this->games->encode(['id' => $from['id'] ?? null] + $data);
                $game = $this->games->decode($token);
                if (null === $record) {
                    $record = new Game($game['id']);
                    $em->persist($record);
                }
                $record->update($data['company'], $token, $game);
                $em->flush();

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
        $game = $this->games->decode($token);
        if (null === $game || null === $this->records->find($game['id'])) {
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
