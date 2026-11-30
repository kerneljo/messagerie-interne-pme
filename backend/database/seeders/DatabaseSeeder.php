<?php

namespace Database\Seeders;

use App\Models\Poste;
use App\Models\Role;
use App\Models\Service;
use App\Models\Utilisateur;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $motDePasse = env('SEED_PASSWORD', 'ChangeMe!2026');

        $direction = Service::firstOrCreate(['nom_service' => 'Direction']);
        $informatique = Service::firstOrCreate(['nom_service' => 'Informatique']);
        $rh = Service::firstOrCreate(['nom_service' => 'Ressources humaines']);

        $admin = Role::firstOrCreate(['libelle' => 'Administrateur']);
        $employe = Role::firstOrCreate(['libelle' => 'Employe']);

        $comptes = [
            ['Admin', 'Systeme', 'admin@entreprise.local', 'Administrateur', $direction, $admin, 'actif'],
            ['Rakoto', 'Alice', 'alice@entreprise.local', 'Développeuse', $informatique, $employe, 'actif'],
            ['Rasoa', 'Bob', 'bob@entreprise.local', 'Technicien réseau', $informatique, $employe, 'actif'],
            ['Randria', 'Carla', 'carla@entreprise.local', 'Responsable RH', $rh, $employe, 'actif'],
            ['Rabe', 'David', 'david@entreprise.local', 'Ancien employé', $rh, $employe, 'desactive'],
        ];

        foreach ($comptes as [$nom, $prenom, $email, $libellePoste, $service, $role, $statut]) {
            $poste = Poste::firstOrCreate(['libelle' => $libellePoste]);

            Utilisateur::firstOrCreate(
                ['email' => $email],
                [
                    'nom' => $nom,
                    'prenom' => $prenom,
                    'mot_de_passe' => $motDePasse,
                    'statut_compte' => $statut,
                    'code_service' => $service->code_service,
                    'code_role' => $role->code_role,
                    'code_poste' => $poste->code_poste,
                ]
            );
        }
    }
}
