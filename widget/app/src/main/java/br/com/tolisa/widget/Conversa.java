package br.com.tolisa.widget;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/** O botão da diva: abre uma conversa nova no Claude, pra anotar um gasto. Não tem tela. O código pessoal não vai junto: é segredo. */
public final class Conversa extends Activity {
    static final String CLAUDE = "com.anthropic.claude";
    static final Uri NOVA =
            Uri.parse("https://claude.ai/new?q=" + Uri.encode("Anota um gasto no tô lisa: "));

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        // o app na conversa nova; se ele não aceitar o link, o app como abrir; sem o app, o navegador
        if (!abre(new Intent(Intent.ACTION_VIEW, NOVA).addCategory(Intent.CATEGORY_BROWSABLE).setPackage(CLAUDE))
                && !abre(getPackageManager().getLaunchIntentForPackage(CLAUDE))) {
            abre(new Intent(Intent.ACTION_VIEW, NOVA));
        }
        finish();
    }

    private boolean abre(Intent i) {
        if (i == null) return false;
        try {
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }
}
