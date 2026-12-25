package com.projectflow.storage;

import com.projectflow.common.Enums.StorageProvider;
import com.projectflow.config.AppProperties;
import com.projectflow.exception.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
@ConditionalOnProperty(name = "app.storage.provider", havingValue = "local", matchIfMissing = true)
public class LocalFileStorageService implements FileStorageService {

    private static final Set<String> BLOCKED_EXTENSIONS = Set.of(
            ".exe", ".bat", ".cmd", ".sh", ".ps1", ".js", ".jsp", ".php", ".py", ".dll", ".msi"
    );

    private final Path rootDir;

    public LocalFileStorageService(AppProperties appProperties) {
        this.rootDir = Paths.get(appProperties.getStorage().getLocalDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(this.rootDir);
        } catch (IOException ex) {
            throw new IllegalStateException("Could not initialize local storage directory", ex);
        }
    }

    @Override
    public StorageProvider getProvider() {
        return StorageProvider.LOCAL;
    }

    @Override
    public String store(MultipartFile file, String folder) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("File cannot be empty");
        }
        String original = StringUtils.cleanPath(file.getOriginalFilename() == null ? "file" : file.getOriginalFilename());
        if (original.contains("..")) {
            throw ApiException.badRequest("Invalid file name");
        }
        String lower = original.toLowerCase();
        if (BLOCKED_EXTENSIONS.stream().anyMatch(lower::endsWith)) {
            throw ApiException.badRequest("File type is not permitted for security reasons");
        }

        String ext = "";
        int dotIdx = original.lastIndexOf('.');
        if (dotIdx >= 0 && dotIdx < original.length() - 1) {
            ext = original.substring(dotIdx).replaceAll("[^a-zA-Z0-9.]", "");
        }
        String key = folder.replaceAll("[^a-zA-Z0-9/_-]", "") + "/" + UUID.randomUUID() + ext;
        Path target = this.rootDir.resolve(key).normalize();
        if (!target.startsWith(this.rootDir)) {
            throw ApiException.badRequest("Invalid storage path");
        }
        try {
            Files.createDirectories(target.getParent());
            Files.copy(file.getInputStream(), target, StandardCopyOption.REPLACE_EXISTING);
            return key;
        } catch (IOException ex) {
            log.error("Failed to store file locally", ex);
            throw ApiException.badRequest("Failed to store file");
        }
    }

    @Override
    public Resource load(String storageKey) {
        try {
            Path target = this.rootDir.resolve(storageKey).normalize();
            if (!target.startsWith(this.rootDir) || !Files.exists(target)) {
                throw ApiException.notFound("File not found");
            }
            Resource resource = new UrlResource(target.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                throw ApiException.notFound("File is not readable");
            }
            return resource;
        } catch (MalformedURLException ex) {
            throw ApiException.notFound("File not found");
        }
    }

    @Override
    public void delete(String storageKey) {
        try {
            Path target = this.rootDir.resolve(storageKey).normalize();
            if (target.startsWith(this.rootDir)) {
                Files.deleteIfExists(target);
            }
        } catch (IOException ex) {
            log.warn("Could not delete local file {}: {}", storageKey, ex.getMessage());
        }
    }
}
