package br.com.tolisa.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.file.Files;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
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

    private View mostra(String json, String resultado, int altura) {
        Leitura.gaveta(c).edit()
                .putString("conta", json).putString("resultado", resultado).putLong("quando", QUANDO).commit();
        FrameLayout pai = new FrameLayout(c);
        View v = Widget.monta(c, altura).apply(c, pai);
        float d = c.getResources().getDisplayMetrics().density;
        v.measure(View.MeasureSpec.makeMeasureSpec((int) (340 * d), View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec((int) ((altura > 0 ? altura : 190) * d), View.MeasureSpec.EXACTLY));
        v.layout(0, 0, v.getMeasuredWidth(), v.getMeasuredHeight());
        return v;
    }

    private static String texto(View v, int id) {
        TextView t = v.findViewById(id);
        return t.isShown() || t.getVisibility() == View.VISIBLE ? t.getText().toString().replace('\u00a0', ' ') : null;
    }

    private static String quando() {
        return new SimpleDateFormat("dd/MM HH:mm", Locale.ROOT).format(new Date(QUANDO));
    }

    @Test
    public void dinheiroComVirgula() {
        assertEquals("R$\u00a00,00", Conta.reais(0));
        assertEquals("R$\u00a020,05", Conta.reais(2005));
        assertEquals("R$\u00a01.234.567,80", Conta.reais(123456780));
    }

    @Test
    public void mostraAsQuatroMaioresEOResto() {
        View v = mostra(CHEIA, "BOA", 190);
        assertEquals("Me devem R$ 1.234,50", texto(v, R.id.destaque));
        assertEquals("Eu devo R$ 30,10", texto(v, R.id.devo));
        assertEquals("Bia · praia", texto(v, R.id.quem1));
        assertEquals(" · R$ 1.000,00", texto(v, R.id.valor1));
        assertEquals("Caio · praia", texto(v, R.id.quem2));
        assertEquals("Edu · praia", texto(v, R.id.quem4));
        assertEquals("+2", texto(v, R.id.sobra));
        assertEquals("atualizado " + quando(), texto(v, R.id.rodape));
    }

    @Test
    public void baixinhoMostraMenosLinhasSemCortar() {
        for (int altura = 116; altura <= 200; altura += 6) {
            View v = mostra(CHEIA, "BOA", altura);
            int n = Widget.cabem(altura, 1);
            assertEquals("+" + (6 - n), texto(v, R.id.sobra));
            View ultima = v.findViewById(new int[] {R.id.linha1, R.id.linha2, R.id.linha3, R.id.linha4}[n - 1]);
            assertTrue("cortou em " + altura, ultima.getBottom() <= ((View) ultima.getParent()).getHeight());
        }
    }

    @Test
    public void tudoQuite() {
        View v = mostra(conta("0", "0", ""), "BOA", 190);
        assertEquals("Tudo quite", texto(v, R.id.destaque));
        assertEquals(View.GONE, v.findViewById(R.id.devo).getVisibility());
        assertEquals(View.GONE, v.findViewById(R.id.sobra).getVisibility());
    }

    @Test
    public void avisaQueFaltamEventos() {
        View v = mostra(conta("20", "0", ",\"nao_consegui_ler\":1", p("Ana", "20")), "BOA", 190);
        assertEquals("faltam eventos · atualizado " + quando(), texto(v, R.id.rodape));
    }

    @Test
    public void leituraFalhouFicaOUltimoValorComAHoraDele() {
        View v = mostra(CHEIA, "SEM_LEITURA", 190);
        assertEquals("Me devem R$ 1.234,50", texto(v, R.id.destaque));
        assertEquals("não atualizou · de " + quando(), texto(v, R.id.rodape));
        assertEquals("código não vale · de " + quando(), texto(mostra(CHEIA, "CODIGO_NAO_VALE", 190), R.id.rodape));
    }

    @Test
    public void rodapeCompridoNaoCortaAHora() {
        String json = CHEIA.replace(",\"eventos\"", ",\"nao_consegui_ler\":1,\"eventos\"");
        TextView rodape = mostra(json, "CODIGO_NAO_VALE", 190).findViewById(R.id.rodape);
        assertTrue(rodape.getText().toString().startsWith("faltam eventos · código não vale · de "));
        assertEquals(0, rodape.getLayout().getEllipsisCount(0));
    }

    @Test
    public void codigoTortoNaoGuardaNada() {
        Intent i = new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 7);
        Activity a = Robolectric.buildActivity(Configura.class, i).setup().get();
        ((TextView) a.findViewById(R.id.codigo)).setText("abc");
        a.findViewById(R.id.salva).performClick();
        assertEquals(c.getString(R.string.codigo_torto), ((TextView) a.findViewById(R.id.recado)).getText().toString());
        assertFalse(Leitura.gaveta(c).contains("codigo"));
    }

    @Test
    public void nomeCompridoNaoCortaOValor() {
        View v = mostra(conta("20", "0", "", p("Maria Aparecida do Nascimento Albuquerque de Souza", "20")), "BOA", 190);
        TextView valor = v.findViewById(R.id.valor1);
        assertEquals(0, valor.getLayout().getEllipsisCount(0));
        assertTrue(((TextView) v.findViewById(R.id.quem1)).getLayout().getEllipsisCount(0) > 0);
        assertFalse(((View) valor.getParent()).getRight() > ((View) valor.getParent().getParent()).getWidth());
    }

    /** gera as imagens com -Dfotos=<pasta>; se tiver um real.json lá, usa ele */
    @Test
    public void fotos() throws Exception {
        String pasta = System.getProperty("fotos", "");
        if (pasta.isEmpty()) return;
        File real = new File(pasta, "real.json");
        String json = real.exists() ? new String(Files.readAllBytes(real.toPath()), "UTF-8") : CHEIA;
        for (String tema : new String[] {"notnight", "night"}) {
            RuntimeEnvironment.setQualifiers("+" + tema);
            foto(mostra(CHEIA, "BOA", 190), pasta, "exemplo-" + tema);
            foto(mostra(json, "BOA", 190), pasta, "real-" + tema);
            foto(mostra(CHEIA, "SEM_LEITURA", 190), pasta, "falhou-" + tema);
            foto(mostra(CHEIA, "BOA", 130), pasta, "baixo-" + tema);
            foto(mostra(conta("0", "0", ",\"nao_consegui_ler\":1"), "BOA", 190), pasta, "quite-" + tema);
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
