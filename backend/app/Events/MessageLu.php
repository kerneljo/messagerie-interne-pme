<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessageLu implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public int $reference_conversation,
        public int $matricule_lecteur
    ) {}

    public function broadcastOn(): array
    {
        // On prévient tous les gens qui sont dans la conversation
        return [
            new PrivateChannel('conversation.' . $this->reference_conversation),
        ];
    }

    public function broadcastAs(): string
    {
        return 'MessageLu';
    }
}
