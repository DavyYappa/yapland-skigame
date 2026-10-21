<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261019133637 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Skiërs uit de character creator in plaats van vaste bobbleheads';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE app_clients CHANGE bobbleheads skiers JSON NOT NULL');
        // The fixed bobblehead keys mean nothing to the creator; every game starts with the default skiers
        $this->addSql('UPDATE app_clients SET skiers = ?', ['[{"name":"","skin":"#FBE0CC","mouth":"lach","style":"lang","hair":"#E0C27A","beard":"geen","jacket":"#4A7BD0","pants":"#2B2B2B","hat":"muts","hatColor":"#F4A6C0","glasses":"geen"},{"name":"","skin":"#D6A27A","mouth":"grijns","style":"kort","hair":"#5A3A22","beard":"vol","jacket":"#2F6444","pants":"#1F3A5F","hat":"kerstmuts","hatColor":"#C8202F","glasses":"geen"},{"name":"","skin":"#8A5636","mouth":"lach","style":"krullen","hair":"#2B2118","beard":"geen","jacket":"#E07A2E","pants":"#2B2B2B","hat":"oorwarmers","hatColor":"#C8202F","glasses":"rond"},{"name":"","skin":"#EBC3A3","mouth":"oh","style":"staart","hair":"#C8552B","beard":"geen","jacket":"#1D9A8A","pants":"#6B2A2A","hat":"helm","hatColor":"#2B2B2B","glasses":"skibril"}]']);
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE app_clients CHANGE skiers bobbleheads JSON NOT NULL');
        $this->addSql('UPDATE app_clients SET bobbleheads = \'["muts","baard","krullen","bril","staart","helm"]\'');
    }
}
