# backup-notes

A small shell script copies this folder to an external drive every night at 02:30.
It keeps the last fourteen copies and deletes older ones.

Run it by hand with `./backup.sh --now`. The log goes to `~/backup.log`;
check the last line to confirm a run finished.

Restore one file by copying it back from the dated folder. Restoring
everything takes about twenty minutes on the drive we use in the office.

If a run fails, the script exits with code 1 and writes the reason to the log.
Common causes are a full disk and a drive that was unplugged before the copy ended.
