-- Messaggi vocali (webm registrato dall'app) e m4a.
update storage.buckets set allowed_mime_types = allowed_mime_types || array['audio/webm', 'audio/mp4']
where id = 'attachments';
