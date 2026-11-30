<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261130120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Scores van stateless spellen (/spel): bij een game-id in plaats van een klant';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE app_scores ADD game VARCHAR(12) DEFAULT NULL, CHANGE client_id client_id INT DEFAULT NULL');
        $this->addSql('CREATE INDEX IDX_E2535ADE232B318C27BA8E29 ON app_scores (game, points)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DELETE FROM app_scores WHERE client_id IS NULL');
        $this->addSql('DROP INDEX IDX_E2535ADE232B318C27BA8E29 ON app_scores');
        $this->addSql('ALTER TABLE app_scores DROP game, CHANGE client_id client_id INT NOT NULL');
    }
}
