<?php

namespace App\Support;

use App\Events\NotificationCreee;
use App\Models\Notification;

/**
 * Point d'entrée unique : écrit la notification en base puis la diffuse
 * en temps réel. À utiliser partout à la place de Notification::create().
 */
class Notifier
{
    public static function creer(array $donnees): Notification
    {
        $notification = Notification::create($donnees);
        self::diffuser($notification, false);

        return $notification;
    }

    /** Met à jour une notification non lue (regroupement) et la rediffuse. */
    public static function mettreAJour(Notification $notification, array $donnees): Notification
    {
        $notification->update($donnees);
        $notification = $notification->fresh();
        self::diffuser($notification, true);

        return $notification;
    }

    private static function diffuser(Notification $notification, bool $regroupee): void
    {
        // Un échec de diffusion ne doit jamais empêcher l'envoi d'un message.
        try {
            broadcast(new NotificationCreee($notification, $regroupee));
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
