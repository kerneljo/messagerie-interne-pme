<?php

namespace App\Events;

use App\Models\Notification;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

/**
 * Poussé en temps réel vers le seul destinataire de la notification.
 * Si aucun worker de queue ne tourne chez toi, remplace
 * "ShouldBroadcast" par "ShouldBroadcastNow".
 */
class NotificationCreee implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Notification $notification, public bool $regroupee = false)
    {
    }

    public function broadcastOn(): array
    {
        return [new PrivateChannel('utilisateur.' . $this->notification->matricule_destinataire)];
    }

    public function broadcastAs(): string
    {
        return 'notification.creee';
    }

    public function broadcastWith(): array
    {
        $n = $this->notification;

        return [
            'reference_notification' => $n->reference_notification,
            'type' => $n->type,
            'extrait' => $n->extrait,
            'est_lue' => false,
            'date_creation' => $n->date_creation?->toIso8601String(),
            'reference_message' => $n->reference_message,
            'reference_conversation' => $n->reference_conversation,
            // true = mise à jour d'une notification existante (pas de son côté client)
            'regroupee' => $this->regroupee,
        ];
    }
}
