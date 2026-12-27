package br.com.tolisa.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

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
        c.getSystemService(JobScheduler.class).schedule(pedido(c, AGORA).build());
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
            Leitura.gaveta(this).edit().putString("resultado", r.name()).apply();
            Widget.desenhaTodos(this);
            jobFinished(p, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) {
        return false;
    }
}
