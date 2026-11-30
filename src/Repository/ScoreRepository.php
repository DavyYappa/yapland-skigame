<?php

namespace App\Repository;

use App\Entity\Score;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<Score>
 */
class ScoreRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Score::class);
    }

    /** @return list<Score> */
    public function top(string $game, int $limit = 10): array
    {
        return $this->createQueryBuilder('s')
            ->andWhere('s.game = :game')
            ->setParameter('game', $game)
            ->orderBy('s.points', 'DESC')
            ->addOrderBy('s.createdAt', 'ASC')
            ->setMaxResults($limit)
            ->getQuery()
            ->getResult();
    }

    /** @return array<string, int> number of scores per game id */
    public function countPerGame(): array
    {
        $rows = $this->createQueryBuilder('s')
            ->select('s.game AS game, COUNT(s.id) AS n')
            ->groupBy('s.game')
            ->getQuery()
            ->getArrayResult();

        return array_column($rows, 'n', 'game');
    }

    public function deleteForGame(string $game): int
    {
        return $this->createQueryBuilder('s')->delete()->andWhere('s.game = :game')->setParameter('game', $game)->getQuery()->execute();
    }

    public function deleteAll(): int
    {
        return $this->createQueryBuilder('s')->delete()->getQuery()->execute();
    }
}
