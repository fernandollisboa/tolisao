package br.com.tolisa.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;

/** Lê a conta de 30 em 30 minutos, quando tem rede. */
public final class Atualiza extends JobService {
    private static final int SEMPRE = 1;
    private static final int AGORA = 2;

    static void agenda(Context c) {
        JobScheduler j = c.getSystemService(JobScheduler.class);
        // marcar de novo zeraria a contagem dos 30 minutos
        if (j.getPendingJob(SEMPRE) == null) j.schedule(pedido(c, SEMPRE).setPeriodic(30 * 60_000L).build());
    }

    static void agora(Context c) {
        JobInfo.Builder b = pedido(c, AGORA);
        // sem a pressa, o toque no atualizar pode esperar a bateria
        if (Build.VERSION.SDK_INT >= 31) b.setExpedited(true);
        JobScheduler j = c.getSystemService(JobScheduler.class);
        // acabou a cota de pressa do dia: vai do jeito comum
        if (j.schedule(b.build()) == JobScheduler.RESULT_FAILURE) j.schedule(pedido(c, AGORA).build());
    }

    static void para(Context c) {
        JobScheduler j = c.getSystemService(JobScheduler.class);
        j.cancel(SEMPRE);
        j.cancel(AGORA);
    }

    private static JobInfo.Builder pedido(Context c, int id) {
        return new JobInfo.Builder(id, new ComponentName(c, Atualiza.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }

    @Override
    public boolean onStartJob(JobParameters p) {
        String codigo = Leitura.gaveta(this).getString("codigo", null);
        if (codigo == null) return false;
        new Thread(() -> {
            Leitura.Resultado r = Leitura.le(this, codigo);
            // o último widget saiu no meio da leitura: não deixa nada pra trás
            if (Leitura.gaveta(this).getString("codigo", null) == null) Leitura.gaveta(this).edit().clear().apply();
            else Leitura.anota(this, r);
            Widget.desenhaTodos(this);
            jobFinished(p, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        // o Android cortou no meio: tira o "lendo…"
        Leitura.gaveta(this).edit().remove("lendo").apply();
        Widget.desenhaTodos(this);
        return false;
    }
}
