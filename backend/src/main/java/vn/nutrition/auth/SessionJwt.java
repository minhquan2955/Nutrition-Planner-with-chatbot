package vn.nutrition.auth;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Component;

import javax.crypto.spec.SecretKeySpec;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

@Component
class SessionJwt {
    private static final String ISSUER = "nutrition-api";
    private static final JwsHeader HEADER = JwsHeader.with(MacAlgorithm.HS256).type("JWT").build();
    private final NimbusJwtEncoder encoder;
    private final NimbusJwtDecoder decoder;

    SessionJwt(@Value("${app.jwt-secret}") String secret, @Value("${app.cookie-secure}") boolean secureCookie) {
        var key = new SecretKeySpec(signingKey(secret, secureCookie), "HmacSHA256");
        encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(ISSUER));
    }

    String issue(UUID userId, UUID sessionId, Instant issuedAt, Instant expiresAt) {
        var claims = JwtClaimsSet.builder().issuer(ISSUER).subject(userId.toString())
            .id(sessionId.toString()).issuedAt(issuedAt).expiresAt(expiresAt).build();
        return encoder.encode(JwtEncoderParameters.from(HEADER, claims)).getTokenValue();
    }

    Optional<Jwt> verify(String token) {
        try {
            Jwt jwt = decoder.decode(token);
            Instant expiresAt = jwt.getExpiresAt();
            return expiresAt != null && expiresAt.isAfter(Instant.now()) ? Optional.of(jwt) : Optional.empty();
        } catch (JwtException invalidToken) {
            return Optional.empty();
        }
    }

    private static byte[] signingKey(String secret, boolean secureCookie) {
        if (secret.isBlank() && !secureCookie) {
            byte[] key = new byte[32];
            new SecureRandom().nextBytes(key);
            return key;
        }
        byte[] key;
        try {
            key = Base64.getDecoder().decode(secret);
        } catch (IllegalArgumentException invalidSecret) {
            throw new IllegalArgumentException("JWT_SECRET must be a Base64-encoded signing key");
        }
        if (key.length < 32) {
            throw new IllegalArgumentException("JWT_SECRET must encode at least 32 random bytes");
        }
        return key;
    }
}
