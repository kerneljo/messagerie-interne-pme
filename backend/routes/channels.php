<?php

use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Canaux de diffusion
|--------------------------------------------------------------------------
*/

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->matricule === (int) $id;
});

// Notifications en temps réel : chaque utilisateur n'écoute que son propre canal
Broadcast::channel('utilisateur.{matricule}', function ($user, $matricule) {
    return (int) $user->matricule === (int) $matricule;
});

// Canal d'une conversation : seuls les participants peuvent écouter
Broadcast::channel('conversation.{reference}', function ($user, $reference) {
    return \DB::table('participant')
        ->where('reference_conversation', $reference)
        ->where('matricule', $user->matricule)
        ->exists();
});

// Canal de présence : liste des utilisateurs actuellement connectés à l'application
Broadcast::channel('en-ligne', function ($user) {
    return [
        'matricule' => $user->matricule,
        'prenom'    => $user->prenom,
        'nom'       => $user->nom,
    ];
});
