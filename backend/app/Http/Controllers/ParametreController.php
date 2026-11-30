<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use App\Mail\CodeVerificationMail;

class ParametreController extends Controller
{
    /**
     * ÉTAPE 1 : Vérifier le mot de passe actuel
     * Route: POST /api/parametres/mot-de-passe/verifier-actuel
     */
    public function verifierMotDePasseActuel(Request $request)
    {
        $request->validate([
            'mot_de_passe_actuel' => 'required|string',
        ]);

        $user = $request->user();

        if (!Hash::check($request->mot_de_passe_actuel, $user->mot_de_passe)) {
            return response()->json([
                'message' => 'Le mot de passe actuel est incorrect.'
            ], 403);
        }

        return response()->json(['message' => 'Mot de passe vérifié.']);
    }

    /**
     * ÉTAPE 2 : Demander l'envoi de l'OTP
     * Route: POST /api/parametres/mot-de-passe/demander-otp
     */
    public function demanderOtp(Request $request)
    {
        $request->validate([
            'mot_de_passe_actuel' => 'required|string',
            'nouveau_mot_de_passe' => 'required|string|min:8|confirmed',
        ]);

        $user = $request->user();

        if (!Hash::check($request->mot_de_passe_actuel, $user->mot_de_passe)) {
            return response()->json([
                'message' => 'Le mot de passe actuel est incorrect.'
            ], 403);
        }

        // Génération d'un code sécurisé à 6 chiffres
        $code = str_pad(random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        // Stockage temporaire en cache (10 minutes)
        $cacheKey = 'password_change_' . $user->id;

        Cache::put($cacheKey, [
            'code' => $code,
            'nouveau_mot_de_passe' => Hash::make($request->nouveau_mot_de_passe),
            'tentatives' => 0,
        ], now()->addMinutes(10));

        // Envoi de l'email avec sujet ET contexte personnalisés
        try {
            Mail::to($user->email)->send(
                new CodeVerificationMail(
                    $code,
                    'Changement de mot de passe - Messagerie Interne',
                    'changement_mdp' // ✅ Le 3ème argument est maintenant passé
                )
            );
        } catch (\Exception $e) {
            Log::error("Erreur envoi OTP changement mdp : " . $e->getMessage());
            return response()->json([
                'message' => 'Impossible d\'envoyer le code de vérification. Veuillez réessayer.'
            ], 500);
        }

        Log::info("Code OTP changement mdp pour {$user->email} : {$code}");

        return response()->json([
            'message' => 'Un code de vérification a été envoyé à votre adresse email.'
        ]);
    }

    /**
     * ÉTAPE 3 : Valider l'OTP et appliquer le changement
     * Route: POST /api/parametres/mot-de-passe/valider-otp
     */
    public function validerOtp(Request $request)
    {
        $request->validate([
            'code' => 'required|string|size:6',
        ]);

        $user = $request->user();
        $cacheKey = 'password_change_' . $user->id;
        $donnees = Cache::get($cacheKey);

        if (!$donnees) {
            return response()->json([
                'message' => 'Aucune demande en cours ou code expiré. Veuillez recommencer.'
            ], 400);
        }

        // Anti-brute-force : max 5 tentatives
        if ($donnees['tentatives'] >= 5) {
            Cache::forget($cacheKey);
            return response()->json([
                'message' => 'Trop de tentatives échouées. Veuillez recommencer la procédure.'
            ], 429);
        }

        if ($donnees['code'] !== $request->code) {
            $donnees['tentatives']++;
            Cache::put($cacheKey, $donnees, now()->addMinutes(10));

            return response()->json([
                'message' => 'Code invalide. Tentatives restantes : ' . (5 - $donnees['tentatives'])
            ], 400);
        }

        // Succès : on écrit dans la BONNE colonne
        $user->mot_de_passe = $donnees['nouveau_mot_de_passe'];
        $user->save();

        // Nettoyage du cache
        Cache::forget($cacheKey);

        // Sécurité supplémentaire : déconnecter les autres sessions
        if (method_exists($user, 'tokens')) {
            $currentToken = $request->user()->currentAccessToken();
            if ($currentToken) {
                $user->tokens()->where('id', '!=', $currentToken->id)->delete();
            }
        }

        return response()->json([
            'message' => 'Votre mot de passe a été modifié avec succès.'
        ]);
    }
}
