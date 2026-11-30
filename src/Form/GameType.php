<?php

namespace App\Form;

use App\Entity\Client;
use App\Entity\Game;
use Symfony\Component\Form\AbstractType;
use Symfony\Component\Form\Extension\Core\Type\ColorType;
use Symfony\Component\Form\Extension\Core\Type\TextareaType;
use Symfony\Component\Form\Extension\Core\Type\TextType;
use Symfony\Component\Form\Extension\Core\Type\UrlType;
use Symfony\Component\Form\FormBuilderInterface;
use Symfony\Component\OptionsResolver\OptionsResolver;
use Symfony\Component\Validator\Constraints as Assert;

/**
 * The stateless claim form: same fields as ClaimType, but the logo is a link to the
 * client's own site and the result goes into a signed token instead of the database.
 */
class GameType extends AbstractType
{
    public function buildForm(FormBuilderInterface $builder, array $options): void
    {
        $color = static fn (string $label, string $help) => [
            'label' => $label,
            'help' => $help,
            'constraints' => [new Assert\NotBlank(), new Assert\CssColor(formats: Assert\CssColor::HEX_LONG)],
        ];

        $builder
            ->add('company', TextType::class, [
                'label' => 'Bedrijfsnaam',
                'help' => 'Zien enkel wij, niet de spelers.',
                'attr' => ['maxlength' => Game::COMPANY_MAX, 'autocomplete' => 'organization'],
                'constraints' => [new Assert\NotBlank(message: 'Vul jullie bedrijfsnaam in.'), new Assert\Length(max: Game::COMPANY_MAX)],
            ])
            ->add('logo', UrlType::class, [
                'label' => 'Link naar jullie logo',
                'required' => false,
                'default_protocol' => 'https',
                'help' => 'Rechtsklik op het logo op jullie website → "Afbeeldingsadres kopiëren". Begint met https://.',
                'attr' => ['placeholder' => 'https://www.jullie-site.be/logo.png'],
                'constraints' => [
                    new Assert\Url(protocols: ['https'], requireTld: true, message: 'Plak een link die begint met https://.'),
                    new Assert\Length(max: 500),
                ],
            ])
            ->add('primaryColor', ColorType::class, $color('Hoofdkleur', 'Jas van de skiër en de knoppen.'))
            ->add('secondaryColor', ColorType::class, $color('Tweede kleur', 'Vlaggen van de poortjes.'))
            ->add('accentColor', ColorType::class, $color('Accentkleur', 'Muts en details.'))
            ->add('message', TextareaType::class, [
                'label' => 'Jullie kerstwens',
                'empty_data' => '',
                'attr' => ['maxlength' => Client::MESSAGE_MAX, 'rows' => 3, 'placeholder' => 'Fijne feesten en een sportief 2027!'],
                'help' => \sprintf('Max. %d tekens.', Client::MESSAGE_MAX),
                'constraints' => [new Assert\NotBlank(message: 'Schrijf een kerstwens.'), new Assert\Length(max: Client::MESSAGE_MAX)],
            ])
            ->add('skiers', SkiersType::class);
    }

    public function configureOptions(OptionsResolver $resolver): void
    {
        $resolver->setDefaults(['data_class' => null]);
    }

    // Same field names as the claim form, so assets/claim.js drives the live preview for both
    public function getBlockPrefix(): string
    {
        return 'claim';
    }
}
