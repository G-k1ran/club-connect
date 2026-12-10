package com.clubconnect.campus;

import java.io.IOException;
import java.nio.file.*;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

interface FileStore {
    void put(UUID id,byte[] bytes) throws IOException;
    byte[] get(UUID id) throws IOException;
    void remove(UUID id) throws IOException;
}

@Component
class LocalFileStore implements FileStore {
    private final Path root;

    LocalFileStore(@Value("${UPLOAD_DIRECTORY:./data/uploads}") String directory) throws IOException {
        root=Files.createDirectories(Path.of(directory).toAbsolutePath().normalize()).toRealPath();
    }

    @Override public void put(UUID id,byte[] bytes) throws IOException {
        Path temp=Files.createTempFile(root,"upload-",".tmp");
        try{
            Files.write(temp,bytes);
            Files.move(temp,root.resolve(id.toString()),StandardCopyOption.ATOMIC_MOVE);
        } finally {Files.deleteIfExists(temp);}
    }

    @Override public byte[] get(UUID id) throws IOException {
        Path file=root.resolve(id.toString());
        if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS))throw new NoSuchFileException(id.toString());
        return Files.readAllBytes(file);
    }

    @Override public void remove(UUID id) throws IOException {Files.deleteIfExists(root.resolve(id.toString()));}
}
