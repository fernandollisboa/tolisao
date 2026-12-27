package br.com.tolisa.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.ListView;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.file.Files;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

@RunWith(RobolectricTestRunner.class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = 34, qualifiers = "w411dp-h891dp-xxhdpi")
public class WidgetTest {
    private static final long QUANDO = 1_790_000_000_000L;
    private Context c;

    @Before
    public void abre() {
        c = RuntimeEnvironment.getApplication();
    }

    static String conta(String meDevem, String euDevo, String extra, String... gente) {
        return "{\"me_devem\":" + meDevem + ",\"eu_devo\":" + euDevo + extra
                + ",\"eventos\":[{\"evento\":\"praia\",\"me_deve\":[" + String.join(",", gente) + "]}]}";
    }

    static String p(String nome, String valor) {
        return "{\"nome\":\"" + nome + "\",\"valor\":" + valor + "}";
    }

    private static final String CHEIA = conta("1234.5", "30.1", "",
            p("Ana", "20"), p("Bia", "1000"), p("Caio", "100.5"), p("Duda", "60"), p("Edu", "50"), p("Fê", "4"));

    private void guarda(String json, String resultado) {
        Leitura.gaveta(c).edit()
                .putString("conta", json).putString("resultado", resultado).putLong("quando", QUANDO).commit();
    }

    /** o widget na largura e altura dadas, com a lista que o launcher montaria */
    private View mostra(Tamanho t, int altura) {
        View v = Widget.monta(c, t, 1).apply(c, new FrameLayout(c));
        Linhas.Fabrica f = new Linhas.Fabrica(c, t, 1);
        f.onDataSetChanged();
        ((ListView) v.findViewById(R.id.lista)).setAdapter(new BaseAdapter() {
            public int getCount() { return f.getCount(); }
            public Object getItem(int i) { return i; }
            public long getItemId(int i) { return i; }
            public View getView(int i, View x, ViewGroup pai) { return f.getViewAt(i).apply(c, pai); }
        });
        float d = c.getResources().getDisplayMetrics().density;
        v.measure(View.MeasureSpec.makeMeasureSpec((int) (t.largura * d), View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec((int) (altura * d), View.MeasureSpec.EXACTLY));
        v.layout(0, 0, v.getMeasuredWidth(), v.getMeasuredHeight());
        return v;
    }

    private static String diz(View v, int id) {
        View x = v.findViewById(id);
        return x == null || x.getVisibility() != View.VISIBLE || x.getContentDescription() == null
                ? null : x.getContentDescription().toString().replace('\u00a0', ' ');
    }

    /** cada linha da lista como a pessoa lê */
    private List<String> linhas(Tamanho t) {
        Linhas.Fabrica f = new Linhas.Fabrica(c, t, 1);
        f.onDataSetChanged();
        List<String> r = new ArrayList<>();
        for (int i = 0; i < f.getCount(); i++) {
            View v = f.getViewAt(i).apply(c, new FrameLayout(c));
            StringBuilder s = new StringBuilder();
            for (int id : new int[] {R.id.nome, R.id.evento, R.id.valor}) {
                if (diz(v, id) != null) s.append(s.length() > 0 ? " · " : "").append(diz(v, id));
            }
            r.add(s.toString());
        }
        return r;
    }

    private static String quando() {
        return new SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new Date(QUANDO));
    }

    @Test
    public void dinheiroComVirgula() {
        assertEquals("R$\u00a00,00", Conta.reais(0));
        assertEquals("R$\u00a020,05", Conta.reais(2005));
        assertEquals("1.234.567,80", Conta.numero(123456780));
    }

    @Test
    public void todoMundoDoMaiorProMenorComAHoraNoFim() {
        guarda(CHEIA, "BOA");
        assertEquals(List.of("Bia · praia · 1.000,00", "Caio · praia · 100,50", "Duda · praia · 60,00", "Edu · praia · 50,00",
                "Ana · praia · 20,00", "Fê · praia · 4,00", "eu devo · 30,10", "atualizado " + quando()), linhas(Tamanho.MAIOR));
        assertEquals(linhas(Tamanho.MAIOR), linhas(Tamanho.EM_PE));
        assertEquals("Bia · 1.000,00", linhas(Tamanho.PEQUENO).get(0));
        for (Tamanho t : Tamanho.values()) assertEquals("R$ 1.234,50", diz(mostra(t, 257), R.id.total));
    }

    @Test
    public void tudoQuite() {
        guarda(conta("0", "0", ""), "BOA");
        for (Tamanho t : Tamanho.values()) {
            assertEquals("Tudo quite", diz(mostra(t, 257), R.id.total));
            assertEquals(List.of("atualizado " + quando()), linhas(t));
        }
    }

    @Test
    public void avisosVemEmCima() {
        guarda(conta("20", "0", ",\"nao_consegui_ler\":1", p("Ana", "20")), "SEM_LEITURA");
        assertEquals(List.of("não atualizou", "valor de " + quando(), "faltam eventos", "Ana · 20,00"), linhas(Tamanho.PEQUENO));
        guarda(CHEIA, "CODIGO_NAO_VALE");
        assertEquals("o código não vale", linhas(Tamanho.MAIOR).get(0));
        assertEquals("R$ 1.234,50", diz(mostra(Tamanho.MAIOR, 257), R.id.total));
    }

    @Test
    public void nadaPassaDaLargura() {
        String longo = "Maria Aparecida do Nascimento Albuquerque de Souza";
        guarda(conta("1234567.89", "0", "", p(longo, "1234567.89")).replace("praia", longo), "BOA");
        float d = c.getResources().getDisplayMetrics().density;
        for (Tamanho t : Tamanho.values()) {
            View v = mostra(t, 257);
            int lista = v.findViewById(R.id.lista).getWidth();
            assertTrue(t + " total", largura(v, R.id.total) <= lista - t.botoes * d + 1);
            View l = ((ListView) v.findViewById(R.id.lista)).getChildAt(0);
            assertTrue(t + " linha " + largura(l, R.id.nome) + "+" + largura(l, R.id.valor) + " de " + lista, largura(l, R.id.nome) + largura(l, R.id.valor) + 10 * d <= lista + 1);
            assertEquals(t + " valor inteiro", largura(l, R.id.valor), l.findViewById(R.id.valor).getWidth());
        }
    }

    private static int largura(View v, int id) {
        return ((ImageView) v.findViewById(id)).getDrawable().getIntrinsicWidth();
    }

    @Test
    public void aCorSegueAPessoa() throws JSONException {
        List<Conta.Linha> gente = new Conta(CHEIA).linhas;
        int[] cores = Conta.cores(gente);
        assertEquals(6, java.util.Arrays.stream(cores).distinct().count());
        List<Conta.Linha> repete = List.of(gente.get(0), new Conta.Linha("BIA ", "bar", 5));
        assertEquals(Conta.cores(repete)[0], Conta.cores(repete)[1]);
    }

    private Activity configura(int id) {
        Intent i = new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        return Robolectric.buildActivity(Configura.class, i).create().get();
    }

    @Test
    public void codigoTortoNaoGuardaNada() {
        Activity a = configura(7);
        ((TextView) a.findViewById(R.id.codigo)).setText("abc");
        a.findViewById(R.id.salva).performClick();
        assertEquals(c.getString(R.string.codigo_torto), ((TextView) a.findViewById(R.id.recado)).getText().toString());
        assertFalse(Leitura.gaveta(c).contains("codigo"));
    }

    @Test
    public void oSegundoWidgetNaoPedeOCodigoDeNovo() {
        Leitura.gaveta(c).edit().putString("codigo", "a".repeat(32)).commit();
        Activity a = configura(8);
        assertTrue(a.isFinishing());
        assertEquals(Activity.RESULT_OK, shadowOf(a).getResultCode());
        // abrir de novo no mesmo widget é pra trocar o código
        assertFalse(configura(8).isFinishing());
    }

    @Test
    public void oBalaoAbreOClaudeSemOCodigo() {
        Leitura.gaveta(c).edit().putString("codigo", "a".repeat(32)).commit();
        Activity a = Robolectric.buildActivity(Conversa.class).create().get();
        Intent i = shadowOf(a).getNextStartedActivity();
        assertNotNull(i);
        assertEquals("claude.ai", i.getData().getHost());
        assertEquals(Conversa.CLAUDE, i.getPackage());
        assertFalse(i.toUri(0).contains("aaaa"));
    }

    @Test
    public void tirarOUltimoApagaOCodigo() {
        Leitura.gaveta(c).edit().putString("codigo", "a".repeat(32)).commit();
        new WidgetPequeno().onDisabled(c);
        assertTrue(Leitura.gaveta(c).getAll().isEmpty());
    }

    /** gera as imagens com -Dfotos=<pasta>; se tiver um real.json lá, faz as dele também */
    @Test
    public void fotos() throws Exception {
        String pasta = System.getProperty("fotos", "");
        if (pasta.isEmpty()) return;
        File real = new File(pasta, "real.json");
        for (String tema : new String[] {"notnight", "night"}) {
            RuntimeEnvironment.setQualifiers("+" + tema);
            for (Tamanho t : Tamanho.values()) {
                int altura = t == Tamanho.PEQUENO ? 122 : 257;
                String fim = "-" + t.name().toLowerCase(Locale.ROOT) + "-" + tema;
                guarda(CHEIA, "BOA");
                foto(mostra(t, altura), pasta, "exemplo" + fim);
                guarda(CHEIA, "SEM_LEITURA");
                foto(mostra(t, altura), pasta, "falhou" + fim);
                guarda(conta("0", "0", ""), "BOA");
                foto(mostra(t, altura), pasta, "quite" + fim);
                if (!real.exists()) continue;
                guarda(new String(Files.readAllBytes(real.toPath()), "UTF-8"), "BOA");
                foto(mostra(t, altura), pasta, "real" + fim);
            }
        }
    }

    private static void foto(View v, String pasta, String nome) throws Exception {
        Bitmap b = Bitmap.createBitmap(v.getWidth(), v.getHeight(), Bitmap.Config.ARGB_8888);
        v.draw(new Canvas(b));
        try (FileOutputStream f = new FileOutputStream(new File(pasta, nome + ".png"))) {
            b.compress(Bitmap.CompressFormat.PNG, 100, f);
        }
    }
}
