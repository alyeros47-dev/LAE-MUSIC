# Keep owner inspection application APIs stable for real instrumentation. The
# normal release keeps its original shrinking/obfuscation rules. Library code
# is still minimized and this app remains non-debuggable.
-keep class com.laemusic.listener.** { *; }
