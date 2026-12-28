package br.com.tolisa.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;

/** As linhas que rolam: o aviso (se tiver), quem me deve, o que eu devo e a hora da leitura. */
public final class Linhas extends RemoteViewsService {
    static final String TAMANHO = "tamanho";

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent i) {
        return new Fabrica(
                this,
                Tamanho.valueOf(i.getStringExtra(TAMANHO)),
                i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID));
    }

    /** uma linha: pessoa null é aviso ou hora, só com o texto */
    private record Item(Conta.Linha pessoa, String texto, boolean eu) {}

    static final class Fabrica implements RemoteViewsFactory {
        private final Context c;
        private final Tamanho t;
        private final int id;
        private List<Item> itens = new ArrayList<>();
        private float cabe;

        Fabrica(Context c, Tamanho t, int id) {
            this.c = c;
            this.t = t;
            this.id = id;
        }

        @Override
        public void onDataSetChanged() {
            cabe = Widget.largura(c, t, id);
            itens = itens(Leitura.gaveta(c));
        }

        private static List<Item> itens(SharedPreferences g) {
            List<Item> r = new ArrayList<>();
            Conta conta;
            try {
                conta = new Conta(g.getString("conta", ""));
            } catch (JSONException e) {
                return r;
            }
            // com o dia junto: sem rede o widget passa a noite com a mesma hora
            String quando = new SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new Date(g.getLong("quando", 0)));
            String resultado = g.getString("resultado", "");
            boolean naoVale = resultado.equals(Leitura.Resultado.CODIGO_NAO_VALE.name());
            boolean falhou = naoVale || resultado.equals(Leitura.Resultado.SEM_LEITURA.name());
            if (falhou) {
                r.add(aviso(naoVale ? "o código não vale" : "não atualizou"));
                r.add(aviso("valor de " + quando));
            }
            if (conta.faltam) r.add(aviso("faltam eventos"));
            for (Conta.Linha l : conta.linhas) r.add(new Item(l, null, false));
            if (conta.euDevo > 0) r.add(new Item(new Conta.Linha("eu devo", "", conta.euDevo), null, true));
            if (!falhou) r.add(aviso("atualizado " + quando));
            return r;
        }

        private static Item aviso(String texto) {
            return new Item(null, texto, false);
        }

        @Override
        public RemoteViews getViewAt(int i) {
            if (i >= itens.size()) return null;
            Item x = itens.get(i);
            Letra letra = new Letra(c);
            boolean pessoa = x.pessoa != null, grande = pessoa && !x.eu && t == Tamanho.MAIOR;
            RemoteViews v = new RemoteViews(
                    c.getPackageName(),
                    !pessoa ? R.layout.linha_aviso : grande ? R.layout.linha_pessoa : R.layout.linha_nota);
            v.setOnClickFillInIntent(R.id.linha, new Intent());
            if (!pessoa) {
                letra.escreve(v, R.id.nome, x.texto, 16, R.color.apagada, cabe);
                return v;
            }
            String valor = Conta.numero(x.pessoa.centavos());
            int sp = grande ? 32 : 19;
            float sobra = cabe - letra.escreve(v, R.id.valor, valor, sp, x.eu ? R.color.deve : R.color.recebe, cabe);
            // o respiro, ou o pontilhado
            sobra -= grande ? 8 : 10 + 8;
            letra.escreve(v, R.id.nome, x.pessoa.nome(), grande ? 22 : 19, R.color.tinta, sobra);
            boolean evento = t != Tamanho.PEQUENO && !x.eu;
            v.setViewVisibility(R.id.evento, evento ? View.VISIBLE : View.GONE);
            if (evento) letra.escreve(v, R.id.evento, x.pessoa.evento(), 16, R.color.apagada, grande ? sobra : cabe);
            return v;
        }

        @Override
        public int getCount() {
            return itens.size();
        }

        @Override
        public int getViewTypeCount() {
            return 3;
        }

        @Override
        public long getItemId(int i) {
            return i;
        }

        @Override
        public boolean hasStableIds() {
            return false;
        }

        @Override
        public RemoteViews getLoadingView() {
            return new RemoteViews(c.getPackageName(), R.layout.linha_aviso);
        }

        @Override
        public void onCreate() {}

        @Override
        public void onDestroy() {}
    }
}
