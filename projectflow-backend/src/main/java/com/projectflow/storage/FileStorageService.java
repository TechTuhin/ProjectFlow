package com.projectflow.storage;

import com.projectflow.common.Enums.StorageProvider;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

public interface FileStorageService {
    StorageProvider getProvider();
    String store(MultipartFile file, String folder);
    Resource load(String storageKey);
    void delete(String storageKey);
}
