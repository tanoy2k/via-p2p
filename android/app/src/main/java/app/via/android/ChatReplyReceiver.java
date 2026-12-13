package app.via.android;
import android.app.*;import android.content.*;import android.os.Bundle;
public final class ChatReplyReceiver extends BroadcastReceiver {
 public void onReceive(Context context,Intent intent){
  if (SessionGate.locked(context)) return;
  Bundle data=RemoteInput.getResultsFromIntent(intent);if(data==null)return;CharSequence reply=data.getCharSequence("reply");if(reply==null||reply.toString().trim().isEmpty())return;
  String text=reply.toString(),peerId=intent.getStringExtra("peerId");if(peerId==null)return;
  PendingResult pending=goAsync();
  new Thread(()->{try{
   if(ViaService.instance==null)androidx.core.content.ContextCompat.startForegroundService(context,new Intent(context,ViaService.class));
   long until=android.os.SystemClock.elapsedRealtime()+10000;
   while((ViaService.instance==null||ViaService.instance.chat==null)&&android.os.SystemClock.elapsedRealtime()<until)Thread.sleep(100);
   ViaService s=ViaService.instance;if(s==null||s.chat==null)throw new IllegalStateException("Servicio no disponible");if(s!=null&&s.chat!=null){s.chat.send(peerId,text,"chat",null);context.getSystemService(NotificationManager.class).cancel(intent.getIntExtra("notificationId",0));}
  }catch(Exception ignored){
   Intent open=new Intent(context,MainActivity.class).setAction(Intent.ACTION_VIEW).putExtra("screen","Chats").putExtra("chatPeerId",peerId).putExtra("chatDraft",text).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP);
   int id=intent.getIntExtra("notificationId",2000);
   PendingIntent retry=PendingIntent.getActivity(context,id,open,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
   context.getSystemService(NotificationManager.class).notify(id,new Notification.Builder(context,"incoming-quiet").setSmallIcon(app.via.android.R.drawable.ic_notification).setContentTitle("No se pudo guardar tu respuesta").setContentText("Tocá para recuperar el borrador y volver a enviarlo.").setContentIntent(retry).setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true).build());
  }finally{pending.finish();}},"via-chat-reply").start();
 }
}
