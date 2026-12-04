<?php

namespace App\Events;

use App\Http\Controllers\MessageController;
use App\Models\Message;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessageEnvoye implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Message $message) {}

    public function broadcastOn(): array
    {
        $canaux = [
            // 1. Canal de la conversation (pour Discussion.jsx qui affiche les messages en temps réel)
            new PrivateChannel('conversation.' . $this->message->reference_conversation),
        ];

        // 2. Canal personnel de chaque participant (pour MessagerieContext qui met à jour la liste)
        //    On exclut l'expéditeur car il a déjà son message dans Discussion.jsx.
        $this->message->loadMissing('conversation.participants');

        foreach ($this->message->conversation->participants as $p) {
            if ($p->matricule !== $this->message->matricule_expediteur) {
                $canaux[] = new PrivateChannel("utilisateur.{$p->matricule}");
            }
        }

        return $canaux;
    }

    public function broadcastAs(): string
    {
        return 'MessageEnvoye';
    }

    public function broadcastWith(): array
    {
        // On réutilise le presenter existant pour avoir exactement la même forme
        // que ce que renvoie l'API REST. Le front pourra donc utiliser le même rendu.
        $this->message->loadMissing(['expediteur', 'fichiers', 'parent.expediteur']);
        $this->message->loadCount('lecteurs');

        return [
            'message' => MessageController::presenter($this->message),
        ];
    }
}
