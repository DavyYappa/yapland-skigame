<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261019130948 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Bobblehead-skiërs per klant';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE app_clients ADD bobbleheads JSON NOT NULL');
        // Games that already exist get every bobblehead, like a new one
        $this->addSql('UPDATE app_clients SET bobbleheads = \'["muts","baard","krullen","bril","staart","helm"]\'');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE app_clients DROP bobbleheads');
    }
}
