package vn.nutrition.auth;
import java.time.LocalDate;
import java.util.UUID;
public record Account(UUID id, String email, String displayName, String role, UUID sessionContext, LocalDate birthDate) {}
