<?php

namespace App\Controller\Admin;

use App\Entity\Game;
use App\Repository\GameRepository;
use App\Repository\ScoreRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bridge\Doctrine\Attribute\MapEntity;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Every game made on /maak: who made it and what it says. Deleting one stops all of its links
 * and removes its scores, for when somebody put something offensive in it.
 */
#[Route('/admin/games')]
class GameController extends AbstractController
{
    #[Route('', name: 'admin_games', methods: ['GET'])]
    public function index(GameRepository $games, ScoreRepository $scores): Response
    {
        return $this->render('admin/game/index.html.twig', [
            'games' => $games->findBy([], ['createdAt' => 'DESC']),
            'score_counts' => $scores->countPerGame(),
        ]);
    }

    #[Route('/{id}/delete', name: 'admin_game_delete', methods: ['POST'], requirements: ['id' => '[a-z0-9]{12}'])]
    public function delete(#[MapEntity] Game $game, Request $request, ScoreRepository $scores, EntityManagerInterface $em): Response
    {
        if (!$this->isCsrfTokenValid('delete-game'.$game->getId(), $request->request->getString('_token'))) {
            throw $this->createAccessDeniedException();
        }

        $scores->deleteForGame($game->getId());
        $em->remove($game);
        $em->flush();
        $this->addFlash('success', \sprintf('Het spel van %s is verwijderd. Elke link ervan geeft nu "niet gevonden".', $game->getCompany()));

        return $this->redirectToRoute('admin_games');
    }
}
