<?php

namespace App\Events;

use App\Models\Message;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessageModifie implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public Message $message) {}

    public function broadcastOn(): array
    {
        $canaux = [
            new PrivateChannel('conversation.' . $this->message->reference_conversation),
        ];

        // On prévient aussi les canaux personnels pour la liste des conversations
        $this->message->loadMissing('conversation.participants');
        foreach ($this->message->conversation->participants as $p) {
            $canaux[] = new PrivateChannel("utilisateur.{$p->matricule}");
        }

        return $canaux;
    }

    public function broadcastAs(): string
    {
        return 'MessageModifie';
    }

    public function broadcastWith(): array
    {
        // On renvoie le message complet avec ses réactions à jour
        $this->message->loadMissing(['expediteur', 'fichiers', 'parent.expediteur']);
        $this->message->loadCount('lecteurs');

        return [
            'message' => \App\Http\Controllers\MessageController::presenter($this->message),
        ];
    }
}
