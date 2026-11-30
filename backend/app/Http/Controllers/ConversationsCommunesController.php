<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ConversationsCommunesController extends Controller
{
    /**
     * Groupes et canaux auxquels participent à la fois
     * l'utilisateur connecté et le collaborateur consulté.
     * `role` est le rôle du collaborateur consulté dans la conversation.
     */
    public function index(Request $request, string $matricule)
    {
        $moi = $request->user()->matricule;

        $conversations = DB::table('conversation as c')
            ->join('participant as p1', 'p1.reference_conversation', '=', 'c.reference_conversation')
            ->join('participant as p2', 'p2.reference_conversation', '=', 'c.reference_conversation')
            ->where('p1.matricule', $moi)
            ->where('p2.matricule', $matricule)
            ->whereIn('c.type', ['GROUPE', 'CANAL'])
            ->select(
                'c.reference_conversation',
                'c.titre as nom',
                'c.type',
                'c.emoji_canal',
                'p2.role'
            )
            ->orderBy('c.titre')
            ->get();

        return response()->json($conversations);
    }
}
