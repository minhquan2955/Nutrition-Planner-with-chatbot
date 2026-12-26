package vn.nutrition.auth;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;
public record Account(UUID id, String email, String displayName, String role, UUID sessionContext, LocalDate birthDate, String avatarUrl) {
    public static String avatarUrl(OffsetDateTime updatedAt) {
        return updatedAt == null ? null : "/api/v1/me/avatar?v=" + updatedAt.toInstant().toEpochMilli();
    }
}
