<?php

namespace App\DataFixtures;

use App\Entity\Game;
use App\Entity\Score;
use App\Entity\Skier;
use App\Entity\User;
use App\Service\GameToken;
use App\Service\PlayerNames;
use Doctrine\Bundle\FixturesBundle\Fixture;
use Doctrine\Persistence\ObjectManager;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * Local demo data only: a dev account and two example games from /maak, with scores.
 */
class AppFixtures extends Fixture
{
    public const DEV_EMAIL = 'dev@yappa.be';
    public const DEV_PASSWORD = 'skikerst-lokaal';

    public function __construct(
        private readonly UserPasswordHasherInterface $hasher,
        private readonly PlayerNames $names,
        private readonly GameToken $games,
    ) {
    }

    public function load(ObjectManager $manager): void
    {
        $user = new User(self::DEV_EMAIL);
        $user->setPassword($this->hasher->hashPassword($user, self::DEV_PASSWORD));
        $manager->persist($user);

        $examples = [
            ['Voorbeeld Bakkerij', '#8C2F1B', '#2F6444', '#F2C14E', 'Warme feestdagen en een knapperig 2027, van ons hele team.'],
            ['Voorbeeld Logistiek', '#1D408E', '#A3262A', '#F6BA93', 'Wij zijn even op de latten. Vanaf 5 januari staan we weer voor je klaar.'],
        ];

        foreach ($examples as [$company, $primary, $secondary, $accent, $message]) {
            $token = $this->games->encode([
                'logo' => null,
                'primaryColor' => $primary,
                'secondaryColor' => $secondary,
                'accentColor' => $accent,
                'message' => $message,
                'skiers' => Skier::DEFAULTS,
            ]);
            $settings = $this->games->decode($token);
            $game = new Game($settings['id']);
            $game->update($company, $token, $settings);
            $manager->persist($game);

            for ($i = 0; $i < 6; ++$i) {
                $manager->persist(new Score($settings['id'], $this->names->random(), random_int(80, 900)));
            }
        }

        $manager->flush();
    }
}
