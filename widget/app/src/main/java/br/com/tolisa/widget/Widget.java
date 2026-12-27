package br.com.tolisa.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONException;

public final class Widget extends AppWidgetProvider {
    private static final int[] LINHA = {R.id.linha1, R.id.linha2, R.id.linha3, R.id.linha4};
    private static final int[] QUEM = {R.id.quem1, R.id.quem2, R.id.quem3, R.id.quem4};
    private static final int[] VALOR = {R.id.valor1, R.id.valor2, R.id.valor3, R.id.valor4};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) desenha(c, m, id);
        Atualiza.agenda(c);
        Atualiza.agora(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle opcoes) {
        desenha(c, m, id);
    }

    /** tirou o último widget: some tudo do aparelho, o código junto */
    @Override
    public void onDisabled(Context c) {
        Atualiza.para(c);
        Leitura.gaveta(c).edit().clear().apply();
    }

    static void desenhaTodos(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, Widget.class))) desenha(c, m, id);
    }

    private static void desenha(Context c, AppWidgetManager m, int id) {
        // MAX_HEIGHT é a altura com o celular em pé
        int altura = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        m.updateAppWidget(id, monta(c, altura));
    }

    /** quantas linhas cabem na altura (em dp); sem altura, as 4 */
    static int cabem(int altura, float letra) {
        if (altura <= 0) return LINHA.length;
        // o que não é linha: serrilha 12, respiro 8, destaque 32, tracejado 10, "eu devo" e rodapé
        float resto = altura - 62 - (16 + 19) * letra;
        return Math.max(1, Math.min(LINHA.length, (int) (resto / (3 + 16 * letra))));
    }

    static RemoteViews monta(Context c, int altura) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setOnClickPendingIntent(
                android.R.id.background,
                PendingIntent.getActivity(
                        c,
                        0,
                        new Intent(Intent.ACTION_VIEW, Uri.parse("https://tolisa.com.br/")),
                        PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));

        SharedPreferences g = Leitura.gaveta(c);
        String resultado = g.getString("resultado", "");
        boolean naoVale = resultado.equals(Leitura.Resultado.CODIGO_NAO_VALE.name());
        boolean falhou = naoVale || resultado.equals(Leitura.Resultado.SEM_LEITURA.name());
        Conta conta;
        try {
            conta = new Conta(g.getString("conta", ""));
        } catch (JSONException e) {
            return v; // ainda sem conta: fica o "lendo…" do layout
        }

        v.setTextViewText(R.id.destaque, conta.quite() ? "Tudo quite" : "Me devem " + Conta.reais(conta.meDevem));
        v.setViewVisibility(R.id.devo, conta.quite() ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.devo, "Eu devo " + Conta.reais(conta.euDevo));

        int mostra = Math.min(conta.linhas.size(), cabem(altura, c.getResources().getConfiguration().fontScale));
        for (int i = 0; i < LINHA.length; i++) {
            v.setViewVisibility(LINHA[i], i < mostra ? View.VISIBLE : View.GONE);
            if (i >= mostra) continue;
            v.setTextViewText(QUEM[i], conta.linhas.get(i).quem());
            v.setTextViewText(VALOR[i], " · " + Conta.reais(conta.linhas.get(i).centavos()));
        }
        int sobra = conta.linhas.size() - mostra;
        v.setViewVisibility(R.id.sobra, sobra > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.sobra, "+" + sobra);

        // com o dia junto: sem rede o widget passa a noite com a mesma hora
        String quando = new SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new Date(g.getLong("quando", 0)));
        String hora = naoVale ? "código não vale · de " : falhou ? "não atualizou · de " : "atualizado ";
        v.setTextViewText(R.id.rodape, (conta.faltam ? "faltam eventos · " : "") + hora + quando);
        return v;
    }
}
