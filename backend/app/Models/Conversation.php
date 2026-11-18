<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Conversation extends Model
{
    protected $table = 'conversation';
    protected $primaryKey = 'reference_conversation';
    public $incrementing = true;
    public $timestamps = false;

    protected $fillable = [
        'type',
        'titre',
        'description_canal',
        'identifiant_canal',
        'emoji_canal',
        'est_canal_public',
        'photo_url',
        'matricule_createur',
        'date_creation',
        'date_derniere_activite',
    ];

    protected function casts(): array
    {
        return [
            'date_creation' => 'datetime',
            'date_derniere_activite' => 'datetime',
            'est_canal_public' => 'boolean',
        ];
    }

    public function createur(): BelongsTo
    {
        return $this->belongsTo(Utilisateur::class, 'matricule_createur', 'matricule');
    }

    /** PARTICIPER */
    public function participants(): BelongsToMany
    {
        return $this->belongsToMany(
            Utilisateur::class,
            'participant',
            'reference_conversation',
            'matricule'
        )->withPivot('date_ajout', 'role');
    }

    /** CONTENIR */
    public function messages(): HasMany
    {
        return $this->hasMany(Message::class, 'reference_conversation', 'reference_conversation');
    }

    public function aParticipant(int $matricule): bool
    {
        return $this->participants()->wherePivot('matricule', $matricule)->exists();
    }

    /** Indique si la conversation est un canal public */
    public function estCanalPublic(): bool
    {
        return $this->type === 'CANAL' && (bool) $this->est_canal_public;
    }
}