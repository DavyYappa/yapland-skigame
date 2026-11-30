<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261130094857 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Klanten weg uit de admin: elk spel komt van /maak, scores hangen enkel nog aan een game-id';
    }

    public function up(Schema $schema): void
    {
        // Scores of admin-made games have no game id; they go with the games
        $this->addSql('DELETE FROM app_scores WHERE game IS NULL');
        $this->addSql('ALTER TABLE app_scores DROP FOREIGN KEY `FK_E2535ADE19EB6921`');
        $this->addSql('DROP INDEX IDX_E2535ADE19EB6921 ON app_scores');
        $this->addSql('DROP INDEX IDX_E2535ADE19EB692127BA8E29 ON app_scores');
        $this->addSql('ALTER TABLE app_scores DROP client_id, CHANGE game game VARCHAR(12) NOT NULL');
        $this->addSql('DROP TABLE app_clients');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('CREATE TABLE app_clients (id INT AUTO_INCREMENT NOT NULL, name VARCHAR(120) CHARACTER SET utf8mb4 NOT NULL COLLATE `utf8mb4_0900_ai_ci`, token VARCHAR(16) CHARACTER SET utf8mb4 NOT NULL COLLATE `utf8mb4_0900_ai_ci`, logo_filename VARCHAR(64) CHARACTER SET utf8mb4 DEFAULT NULL COLLATE `utf8mb4_0900_ai_ci`, primary_color VARCHAR(7) CHARACTER SET utf8mb4 NOT NULL COLLATE `utf8mb4_0900_ai_ci`, secondary_color VARCHAR(7) CHARACTER SET utf8mb4 NOT NULL COLLATE `utf8mb4_0900_ai_ci`, accent_color VARCHAR(7) CHARACTER SET utf8mb4 NOT NULL COLLATE `utf8mb4_0900_ai_ci`, message VARCHAR(140) CHARACTER SET utf8mb4 NOT NULL COLLATE `utf8mb4_0900_ai_ci`, active TINYINT NOT NULL, created_at DATETIME NOT NULL, skiers JSON NOT NULL, UNIQUE INDEX UNIQ_ED95AE395F37A13B (token), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4 COLLATE `utf8mb4_0900_ai_ci` ENGINE = InnoDB COMMENT = \'\' ');
        $this->addSql('ALTER TABLE app_scores ADD client_id INT DEFAULT NULL, CHANGE game game VARCHAR(12) DEFAULT NULL');
        $this->addSql('ALTER TABLE app_scores ADD CONSTRAINT `FK_E2535ADE19EB6921` FOREIGN KEY (client_id) REFERENCES app_clients (id) ON UPDATE NO ACTION ON DELETE CASCADE');
        $this->addSql('CREATE INDEX IDX_E2535ADE19EB6921 ON app_scores (client_id)');
        $this->addSql('CREATE INDEX IDX_E2535ADE19EB692127BA8E29 ON app_scores (client_id, points)');
    }
}
