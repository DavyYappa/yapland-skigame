<?php

namespace App\Form;

use App\Entity\Skier;
use Symfony\Component\Form\AbstractType;
use Symfony\Component\Form\CallbackTransformer;
use Symfony\Component\Form\Extension\Core\Type\HiddenType;
use Symfony\Component\Form\FormBuilderInterface;
use Symfony\Component\OptionsResolver\OptionsResolver;

/**
 * The skiers of a game as one hidden JSON field. assets/skiers.js turns it into the
 * character creator; on submit only known options survive (Skier::sanitize).
 */
class SkiersType extends AbstractType
{
    public function buildForm(FormBuilderInterface $builder, array $options): void
    {
        $builder->addModelTransformer(new CallbackTransformer(
            static fn (?array $skiers): string => json_encode($skiers ?? [], \JSON_THROW_ON_ERROR),
            static fn (?string $json): array => Skier::sanitize(json_decode($json ?? '[]', true)),
        ));
    }

    public function configureOptions(OptionsResolver $resolver): void
    {
        $resolver->setDefaults([
            'label' => false,
            'attr' => ['data-skier-options' => json_encode([
                'options' => Skier::OPTIONS,
                'max' => Skier::MAX,
                'nameMax' => Skier::NAME_MAX,
            ], \JSON_THROW_ON_ERROR)],
        ]);
    }

    public function getParent(): string
    {
        return HiddenType::class;
    }
}
