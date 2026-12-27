package br.com.tolisa.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONException;

/** 3x2: o maior, com a bolinha de cada um. Os outros dois herdam tudo; o que muda está no Tamanho. */
public class Widget extends AppWidgetProvider {
    static final String LE_AGORA = "br.com.tolisa.widget.LE_AGORA";

    @Override
    public void onReceive(Context c, Intent i) {
        if (!LE_AGORA.equals(i.getAction())) {
            super.onReceive(c, i);
            return;
        }
        if (c.getSystemService(ConnectivityManager.class).getActiveNetwork() == null) {
            Leitura.anota(c, Leitura.Resultado.SEM_LEITURA);
        } else {
            Leitura.gaveta(c).edit().putBoolean("lendo", true).apply();
            Atualiza.agora(c);
        }
        desenhaTodos(c);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) desenha(c, m, Tamanho.de(getClass()), id);
        if (Leitura.gaveta(c).getString("codigo", null) == null) return;
        Atualiza.agenda(c);
        Atualiza.agora(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle opcoes) {
        desenha(c, m, Tamanho.de(getClass()), id);
    }

    /** tirou o último widget, dos três: some tudo do aparelho, o código junto */
    @Override
    public void onDisabled(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Tamanho t : Tamanho.values()) if (ids(c, m, t).length > 0) return;
        Atualiza.para(c);
        Leitura.gaveta(c).edit().clear().apply();
    }

    private static int[] ids(Context c, AppWidgetManager m, Tamanho t) {
        return m.getAppWidgetIds(new ComponentName(c, t.provedor));
    }

    static void desenhaTodos(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (Tamanho t : Tamanho.values()) for (int id : ids(c, m, t)) desenha(c, m, t, id);
    }

    private static void desenha(Context c, AppWidgetManager m, Tamanho t, int id) {
        m.updateAppWidget(id, monta(c, t, id));
        m.notifyAppWidgetViewDataChanged(id, R.id.lista);
    }

    /** a largura do conteúdo com o celular em pé, em dp, sem as margens do papel */
    static float largura(Context c, Tamanho t, int id) {
        int w = AppWidgetManager.getInstance(c).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        return (w > 0 ? w : t.largura) - 24;
    }

    static RemoteViews monta(Context c, Tamanho t, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), t.layout);
        PendingIntent site = tela(c, new Intent(Intent.ACTION_VIEW, Uri.parse("https://tolisa.com.br/")));
        v.setOnClickPendingIntent(android.R.id.background, site);
        v.setPendingIntentTemplate(R.id.lista, site);
        v.setOnClickPendingIntent(R.id.conversa, tela(c, new Intent(c, Conversa.class)));
        v.setOnClickPendingIntent(
                R.id.atualiza,
                PendingIntent.getBroadcast(
                        c, 0, new Intent(c, Widget.class).setAction(LE_AGORA), PendingIntent.FLAG_IMMUTABLE));

        Intent linhas = new Intent(c, Linhas.class)
                .putExtra(Linhas.TAMANHO, t.name())
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        // o Android compara o endereço, não os extras: sem isso dois widgets dividem a mesma lista
        linhas.setData(Uri.parse(linhas.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.lista, linhas);

        Letra letra = new Letra(c);
        SharedPreferences g = Leitura.gaveta(c);
        String rotulo = "lendo…", total = "tô lisa";
        try {
            Conta conta = new Conta(g.getString("conta", ""));
            total = conta.quite() ? "Tudo quite" : Conta.reais(conta.meDevem);
            if (!g.getBoolean("lendo", false)) rotulo = conta.quite() ? "tô lisa" : "me devem";
        } catch (JSONException e) {
            // ainda sem conta: fica o "lendo…"
        }
        float cabe = largura(c, t, id) - t.botoes;
        letra.escreveInteiro(v, R.id.total, total, t.letraTotal, R.color.recebe, cabe);
        if (t != Tamanho.PEQUENO) letra.escreve(v, R.id.rotulo, rotulo, 16, R.color.apagada, cabe);
        if (t == Tamanho.EM_PE) letra.escreve(v, R.id.conversa_texto, "Claude", 19, R.color.papel, cabe);
        return v;
    }

    private static PendingIntent tela(Context c, Intent i) {
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
