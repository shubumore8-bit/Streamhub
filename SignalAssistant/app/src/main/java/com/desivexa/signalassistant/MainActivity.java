package com.desivexa.signalassistant;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.net.Uri;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private EditText message;
    private EditText groupCount;
    private TextView imageStatus;
    private TextView progress;
    private Uri imageUri;
    private int sentCount = 0;
    private int targetCount = 10;
    private int pad;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        pad = (int)(20 * getResources().getDisplayMetrics().density);
        if (savedInstanceState != null) {
            sentCount = savedInstanceState.getInt("sentCount", 0);
            targetCount = savedInstanceState.getInt("targetCount", 10);
            String savedUri = savedInstanceState.getString("imageUri");
            if (savedUri != null) imageUri = Uri.parse(savedUri);
        }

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
        note.setText("Ek message + link + photo ko kai groups mein share karne ke liye guided mode. Har group Signal mein khud select karo aur Send confirm karo. App groups ki list nahi padh sakti aur auto-send nahi karti.");
        note.setTextColor(0xFFCFD8DC);
        note.setTextSize(14);
        note.setPadding(0, pad, 0, pad);
        root.addView(note);

        message = new EditText(this);
        message.setHint("Message aur link yahan likho");
        message.setTextColor(0xFFFFFFFF);
        message.setHintTextColor(0xFF90A4AE);
        message.setMinLines(4);
        message.setGravity(48);
        message.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xFF4CAF50));
        root.addView(message, new LinearLayout.LayoutParams(-1, ViewGroup.LayoutParams.WRAP_CONTENT));

        Button chooseImage = new Button(this);
        chooseImage.setText("Gallery se photo chuno");
        root.addView(chooseImage);
        imageStatus = new TextView(this);
        imageStatus.setTextColor(0xFFCFD8DC);
        imageStatus.setTextSize(13);
        imageStatus.setPadding(0, 4, 0, 8);
        root.addView(imageStatus);
        updateImageStatus();
        chooseImage.setOnClickListener(v -> {
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            pick.addCategory(Intent.CATEGORY_OPENABLE);
            pick.setType("image/*");
            pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
            startActivityForResult(pick, 41);
        });

        TextView countLabel = new TextView(this);
        countLabel.setText("Kitne groups mein bhejna hai? (1 se 15)");
        countLabel.setTextColor(0xFFFFFFFF);
        root.addView(countLabel);
        groupCount = new EditText(this);
        groupCount.setInputType(2);
        groupCount.setText(String.valueOf(targetCount));
        groupCount.setTextColor(0xFFFFFFFF);
        groupCount.setHintTextColor(0xFF90A4AE);
        root.addView(groupCount);

        progress = new TextView(this);
        progress.setTextColor(0xFF80CBC4);
        progress.setTextSize(15);
        progress.setPadding(0, pad, 0, 8);
        root.addView(progress);
        updateProgress();

        Button share = new Button(this);
        share.setText("Signal mein agle group ko share karo");
        root.addView(share);
        share.setOnClickListener(v -> shareToNextGroup());

        Button next = new Button(this);
        next.setText("Maine is group mein Send kar diya — next group");
        root.addView(next);
        next.setOnClickListener(v -> {
            if (sentCount >= targetCount) {
                Toast.makeText(this, "Target complete ho gaya", Toast.LENGTH_SHORT).show();
                return;
            }
            sentCount++;
            updateProgress();
            if (sentCount < targetCount) shareToNextGroup();
            else Toast.makeText(this, "Target groups complete. Reset karke naya batch shuru kar sakte ho.", Toast.LENGTH_LONG).show();
        });

        Button reset = new Button(this);
        reset.setText("Naya batch / Reset");
        root.addView(reset);
        reset.setOnClickListener(v -> {
            sentCount = 0;
            updateProgress();
        });

        TextView footer = new TextView(this);
        footer.setText("Har baar Signal mein ek group choose karna aur Send dabana zaroori hai. 'Maine Send kar diya' button tabhi dabao jab message waqai bhej diya ho. Sirf un groups mein share karo jahan aise messages allowed hon.");
        footer.setTextColor(0xFF90A4AE);
        footer.setTextSize(12);
        footer.setPadding(0, pad, 0, 0);
        root.addView(footer);

        setContentView(root);
    }

    private void shareToNextGroup() {
        String text = message.getText().toString().trim();
        if (text.isEmpty()) {
            Toast.makeText(this, "Pehle message ya link likho", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            targetCount = Integer.parseInt(groupCount.getText().toString().trim());
        } catch (Exception e) {
            targetCount = 10;
        }
        if (targetCount < 1 || targetCount > 15) {
            Toast.makeText(this, "Groups ki sankhya 1 se 15 ke beech rakho", Toast.LENGTH_SHORT).show();
            return;
        }
        if (sentCount >= targetCount) {
            Toast.makeText(this, "Batch complete. Reset dabao.", Toast.LENGTH_SHORT).show();
            return;
        }

        Intent send;
        if (imageUri != null) {
            send = new Intent(Intent.ACTION_SEND);
            send.setType("image/*");
            send.putExtra(Intent.EXTRA_STREAM, imageUri);
            send.putExtra(Intent.EXTRA_TEXT, text);
            send.setClipData(ClipData.newUri(getContentResolver(), "Shared photo", imageUri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } else {
            send = new Intent(Intent.ACTION_SEND);
            send.setType("text/plain");
            send.putExtra(Intent.EXTRA_TEXT, text);
        }
        send.setPackage("org.thoughtcrime.securesms");
        try {
            startActivity(send);
        } catch (Exception e) {
            Toast.makeText(this, "Signal share open nahi hua. Signal installed/update hona chahiye.", Toast.LENGTH_LONG).show();
        }
        updateProgress();
    }

    private void updateImageStatus() {
        if (imageStatus != null) imageStatus.setText(imageUri == null ? "Abhi koi photo select nahi hai" : "Photo select ho gayi hai");
    }

    private void updateProgress() {
        if (progress != null) progress.setText("Progress: " + sentCount + " / " + targetCount + " groups marked complete");
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 41 && resultCode == RESULT_OK && data != null && data.getData() != null) {
            imageUri = data.getData();
            try {
                getContentResolver().takePersistableUriPermission(imageUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } catch (Exception ignored) { }
            updateImageStatus();
        }
    }

    @Override protected void onSaveInstanceState(Bundle outState) {
        outState.putInt("sentCount", sentCount);
        outState.putInt("targetCount", targetCount);
        if (imageUri != null) outState.putString("imageUri", imageUri.toString());
        super.onSaveInstanceState(outState);
    }
}
