<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('conversation', function (Blueprint $table) {
            $table->timestamp('date_derniere_activite')
                  ->nullable()
                  ->after('date_creation')
                  ->comment('Date de la dernière activité (message, modification)');
        });
    }

    public function down(): void
    {
        Schema::table('conversation', function (Blueprint $table) {
            $table->dropColumn('date_derniere_activite');
        });
    }
};
