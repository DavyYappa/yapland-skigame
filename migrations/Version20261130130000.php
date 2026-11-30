<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261130130000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Uitnodigingen, mailing en mailwachtrij weg: iedereen gebruikt nu /maak';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('DROP TABLE IF EXISTS app_invitations');
        $this->addSql('DROP TABLE IF EXISTS app_mailing');
        $this->addSql('DROP TABLE IF EXISTS messenger_messages');
    }

    public function down(Schema $schema): void
    {
        // The data is gone for good; this only brings the empty tables back
        $this->throwIrreversibleMigrationException('De uitnodigingen en mails zijn gewist en komen niet terug.');
    }
}
