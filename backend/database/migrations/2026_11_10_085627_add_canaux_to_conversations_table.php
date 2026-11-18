<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('conversation', function (Blueprint $table) {
            // Nature du canal
            $table->boolean('est_canal_public')
                  ->default(false)
                  ->after('type')
                  ->comment('true si le canal est public et rejoignable librement');

            // Description du canal (visible dans le header + la liste)
            $table->string('description_canal', 500)
                  ->nullable()
                  ->after('titre')
                  ->comment('Texte descriptif affiché sous le titre du canal');

            // Identifiant unique URL-safe (#general → /canaux/general)
            $table->string('identifiant_canal', 100)
                  ->nullable()
                  ->unique()
                  ->after('titre')
                  ->comment('Slug unique pour l\'URL du canal');

            // Emoji affiché à la place de l'avatar (#, 📢, 🎯, …)
            $table->string('emoji_canal', 10)
                  ->default('#')
                  ->after('description_canal')
                  ->comment('Emoji ou caractère affiché à la place de l\'avatar');

            // Index pour la recherche
            $table->index(['type', 'est_canal_public'], 'idx_conversation_canal');
        });
    }

    public function down(): void
    {
        Schema::table('conversation', function (Blueprint $table) {
            $table->dropIndex('idx_conversation_canal');
            $table->dropColumn([
                'est_canal_public',
                'description_canal',
                'identifiant_canal',
                'emoji_canal',
            ]);
        });
    }
};
