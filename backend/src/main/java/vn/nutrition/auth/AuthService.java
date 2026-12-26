package vn.nutrition.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.nutrition.common.ApiException;
import vn.nutrition.profile.ProfileService;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {
    public static final int MAX_AVATAR_BYTES = 5 * 1024 * 1024;
    private final JdbcTemplate db;
    private final PasswordEncoder passwords;
    private final SessionService sessions;
    private final ProfileService profiles;
    private final String dummyHash;
    public AuthService(JdbcTemplate db,PasswordEncoder passwords,SessionService sessions,ProfileService profiles) {
        this.db=db;this.passwords=passwords;this.sessions=sessions;this.profiles=profiles;this.dummyHash=passwords.encode(UUID.randomUUID().toString());
    }
    public static String email(String value) { return value==null?null:value.trim().toLowerCase(Locale.ROOT); }
    private void validPassword(String value,String field) {
        if(value==null || value.length()<12 || value.getBytes(StandardCharsets.UTF_8).length>72)
            throw ApiException.field(field,"Mật khẩu cần tối thiểu 12 ký tự và không vượt quá giới hạn cho phép.");
    }
    @Transactional
    public Account register(String email,String password,String name) {
        validPassword(password,"password");
        Account account=new Account(UUID.randomUUID(),email(email),name.strip(),"USER",null,null,null);
        try { db.update("INSERT INTO users(id,email,password_hash,display_name,role,status) VALUES(?,?,?,?,?,'ACTIVE')",account.id(),account.email(),passwords.encode(password),account.displayName(),account.role()); }
        catch(DuplicateKeyException e) { throw new ApiException(409,"EMAIL_EXISTS","Email này đã được đăng ký."); }
        return account;
    }
    private record Credentials(Account account,String hash,String status) {}
    @Transactional
    public Account login(String email,String password,HttpServletRequest request,HttpServletResponse response) {
        // Lock the account row so a concurrent password change cannot leave a newly created session alive.
        var rows=db.query("SELECT * FROM users WHERE email=? FOR UPDATE",(rs,n)->new Credentials(
            new Account(rs.getObject("id",UUID.class),rs.getString("email"),rs.getString("display_name"),rs.getString("role"),null,
                rs.getObject("birth_date",LocalDate.class),Account.avatarUrl(rs.getObject("avatar_updated_at",OffsetDateTime.class))),
            rs.getString("password_hash"),rs.getString("status")),email(email));
        Credentials found=rows.isEmpty()?null:rows.getFirst();
        boolean matches= password!=null && password.getBytes(StandardCharsets.UTF_8).length<=72 && passwords.matches(password,found==null?dummyHash:found.hash());
        if(found==null || !matches || !found.status().equals("ACTIVE")) throw new ApiException(401,"INVALID_CREDENTIALS","Email hoặc mật khẩu không đúng, hoặc tài khoản không hoạt động.");
        UUID context=sessions.create(found.account().id(),request,response);
        var account=found.account();return new Account(account.id(),account.email(),account.displayName(),account.role(),context,account.birthDate(),account.avatarUrl());
    }
    public record AccountDetails(Account account,ProfileService.View profile) {}
    @Transactional
    public AccountDetails updateAccount(Account account,String name,LocalDate birthDate,int expectedProfileVersion) {
        var profile=profiles.updateBirthDate(account,birthDate,expectedProfileVersion);
        var updated=db.queryForObject("UPDATE users SET display_name=? WHERE id=? RETURNING email,role,birth_date,avatar_updated_at",
            (rs,n)->new Account(account.id(),rs.getString("email"),name,rs.getString("role"),account.sessionContext(),
                rs.getObject("birth_date",LocalDate.class),Account.avatarUrl(rs.getObject("avatar_updated_at",OffsetDateTime.class))),
            name,account.id());
        return new AccountDetails(updated,profile);
    }
    public record AvatarBinary(byte[] data, String contentType) {}
    @Transactional(readOnly = true)
    public AvatarBinary getAvatar(UUID userId) {
        var rows = db.query("SELECT avatar_data, avatar_content_type FROM users WHERE id=? AND avatar_data IS NOT NULL",
            (rs, n) -> new AvatarBinary(rs.getBytes("avatar_data"), rs.getString("avatar_content_type")), userId);
        return rows.isEmpty() ? null : rows.getFirst();
    }
    @Transactional
    public Account uploadAvatar(Account account, byte[] data) {
        if (data == null || data.length == 0) {
            throw ApiException.field("file", "Vui lòng chọn tệp ảnh đại diện.");
        }
        if (data.length > MAX_AVATAR_BYTES) {
            throw new ApiException(400, "AVATAR_TOO_LARGE", "Ảnh đại diện vượt quá 5 MB.", java.util.Map.of("file", "Chọn ảnh tối đa 5 MB."));
        }
        String contentType = detectImageType(data);
        if (contentType == null) {
            throw new ApiException(400, "INVALID_AVATAR", "Chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP.", java.util.Map.of("file", "Chỉ chấp nhận tệp PNG, JPG hoặc WebP hợp lệ."));
        }
        OffsetDateTime updatedAt = db.queryForObject(
            "UPDATE users SET avatar_data=?, avatar_content_type=?, avatar_updated_at=now() WHERE id=? RETURNING avatar_updated_at",
            (rs, n) -> rs.getObject("avatar_updated_at", OffsetDateTime.class),
            data, contentType, account.id());
        return new Account(account.id(), account.email(), account.displayName(), account.role(), account.sessionContext(),
            account.birthDate(), Account.avatarUrl(updatedAt));
    }
    @Transactional
    public Account deleteAvatar(Account account) {
        db.update("UPDATE users SET avatar_data=NULL, avatar_content_type=NULL, avatar_updated_at=NULL WHERE id=?", account.id());
        return new Account(account.id(), account.email(), account.displayName(), account.role(), account.sessionContext(),
            account.birthDate(), null);
    }
    private static String detectImageType(byte[] data) {
        if (data.length >= 8
            && (data[0] & 0xFF) == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G'
            && data[4] == 0x0D && data[5] == 0x0A && data[6] == 0x1A && data[7] == 0x0A) {
            return "image/png";
        }
        if (data.length >= 3
            && (data[0] & 0xFF) == 0xFF && (data[1] & 0xFF) == 0xD8 && (data[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (data.length >= 12
            && data[0] == 'R' && data[1] == 'I' && data[2] == 'F' && data[3] == 'F'
            && data[8] == 'W' && data[9] == 'E' && data[10] == 'B' && data[11] == 'P') {
            return "image/webp";
        }
        return null;
    }
    @Transactional
    public void changePassword(Account account,String current,String next,HttpServletResponse response) {
        validPassword(next,"newPassword");
        String hash=db.queryForObject("SELECT password_hash FROM users WHERE id=? FOR UPDATE",String.class,account.id());
        if(current==null || current.getBytes(StandardCharsets.UTF_8).length>72 || !passwords.matches(current,hash)) throw ApiException.field("currentPassword","Mật khẩu hiện tại không đúng.");
        if(passwords.matches(next,hash)) throw ApiException.field("newPassword","Mật khẩu mới cần khác mật khẩu hiện tại.");
        db.update("UPDATE users SET password_hash=? WHERE id=?",passwords.encode(next),account.id());
        sessions.revokeAll(account.id());sessions.clear(response);
    }
}
