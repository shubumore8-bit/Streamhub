package com.desivexa.signalassistant;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        int pad = (int)(20 * getResources().getDisplayMetrics().density);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(0xFF101418);

        TextView title = new TextView(this);
        title.setText("Signal Message Assistant");
        title.setTextColor(0xFFFFFFFF);
        title.setTextSize(23);
        title.setTypeface(null, Typeface.BOLD);
        root.addView(title);

        TextView note = new TextView(this);
        note.setText("Message likho, phir Signal ke share menu se group choose karke khud Send confirm karo. Yeh app Signal ke private groups/chats ko read nahi karti aur confirmation bypass nahi karti.");
        note.setTextColor(0xFFCFD8DC);
        note.setTextSize(14);
        note.setPadding(0, pad, 0, pad);
        root.addView(note);

        EditText message = new EditText(this);
        message.setHint("Apna message yahan likho");
        message.setTextColor(0xFFFFFFFF);
        message.setHintTextColor(0xFF90A4AE);
        message.setMinLines(4);
        message.setGravity(48);
        message.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xFF4CAF50));
        root.addView(message, new LinearLayout.LayoutParams(-1, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button share = new Button(this);
        share.setText("Signal par share karo");
        root.addView(share);
        share.setOnClickListener(v -> {
            String text = message.getText().toString().trim();
            if (text.isEmpty()) {
                Toast.makeText(this, "Pehle message likho", Toast.LENGTH_SHORT).show();
                return;
            }
            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("text/plain");
            intent.putExtra(Intent.EXTRA_TEXT, text);
            intent.setPackage("org.thoughtcrime.securesms");
            try {
                startActivity(intent);
            } catch (Exception e) {
                intent.setPackage(null);
                startActivity(Intent.createChooser(intent, "Signal ya app choose karo"));
            }
        });

        TextView footer = new TextView(this);
        footer.setText("Note: Signal app installed hona chahiye. Group selection aur final sending Signal ke andar manually hogi.");
        footer.setTextColor(0xFF90A4AE);
        footer.setTextSize(12);
        footer.setPadding(0, pad, 0, 0);
        root.addView(footer);

        setContentView(root);
    }
}
