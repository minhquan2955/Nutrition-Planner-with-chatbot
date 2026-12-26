package vn.nutrition.auth;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.nutrition.common.ApiException;

import java.io.IOException;
import java.time.Duration;

@RestController
@RequestMapping("/api/v1/me/avatar")
public class AvatarController {
    private final AuthService auth;

    public AvatarController(AuthService auth) {
        this.auth = auth;
    }

    @GetMapping
    public ResponseEntity<byte[]> get(@AuthenticationPrincipal Account account) {
        var avatar = auth.getAvatar(account.id());
        if (avatar == null) {
            throw new ApiException(404, "AVATAR_NOT_FOUND", "Chưa có ảnh đại diện.");
        }
        return ResponseEntity.ok()
            .contentType(MediaType.parseMediaType(avatar.contentType()))
            .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
            .header(HttpHeaders.CONTENT_DISPOSITION, "inline")
            .header("X-Content-Type-Options", "nosniff")
            .body(avatar.data());
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Account upload(@AuthenticationPrincipal Account account, @RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw ApiException.field("file", "Vui lòng chọn tệp ảnh đại diện.");
        }
        if (file.getSize() > AuthService.MAX_AVATAR_BYTES) {
            throw new ApiException(400, "AVATAR_TOO_LARGE", "Ảnh đại diện vượt quá 5 MB.", java.util.Map.of("file", "Chọn ảnh tối đa 5 MB."));
        }
        try {
            return auth.uploadAvatar(account, file.getBytes());
        } catch (IOException e) {
            throw new ApiException(400, "INVALID_AVATAR", "Không thể đọc tệp ảnh đại diện.");
        }
    }

    @DeleteMapping
    public Account delete(@AuthenticationPrincipal Account account) {
        return auth.deleteAvatar(account);
    }
}
