package vn.nutrition.admin;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.nutrition.auth.Account;
import vn.nutrition.auth.SessionService;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class AdminOpsService {
    public record Overview(
        long totalUsers,
        long activeUsers,
        long lockedUsers,
        long adminUsers,
        long totalFoods,
        long totalRagDocuments,
        long activeRagDocuments,
        long totalMealPlanJobs,
        long succeededMealPlanJobs,
        long failedMealPlanJobs,
        long totalDiaryEntries
    ) {}

    public record UserSummary(
        UUID id,
        String email,
        String displayName,
        String role,
        String status,
        Instant createdAt
    ) {}

    public record UpdateUserStatusRequest(String status) {}

    public record AdminFood(
        String id,
        String name,
        String preparationState,
        BigDecimal kcalPer100g,
        BigDecimal proteinPer100g,
        BigDecimal fatPer100g,
        BigDecimal carbohydratePer100g,
        String sourceTitle,
        String sourceLocator,
        String imageUrl
    ) {}

    public record FoodUpsertRequest(
        String name,
        String preparationState,
        BigDecimal kcalPer100g,
        BigDecimal proteinPer100g,
        BigDecimal fatPer100g,
        BigDecimal carbohydratePer100g,
        String sourceTitle,
        String sourceLocator,
        String imageUrl
    ) {}

    private final JdbcTemplate db;
    private final SessionService sessions;

    public AdminOpsService(JdbcTemplate db, SessionService sessions) {
        this.db = db;
        this.sessions = sessions;
    }

    public Overview overview() {
        long totalUsers = count("SELECT COUNT(*) FROM users");
        long activeUsers = count("SELECT COUNT(*) FROM users WHERE status = 'ACTIVE'");
        long lockedUsers = count("SELECT COUNT(*) FROM users WHERE status = 'LOCKED'");
        long adminUsers = count("SELECT COUNT(*) FROM users WHERE role = 'ADMIN'");
        long totalFoods = count("SELECT COUNT(*) FROM food_lookup");
        long totalRag = count("SELECT COUNT(*) FROM rag_documents");
        long activeRag = count("SELECT COUNT(*) FROM rag_documents WHERE status = 'ACTIVE'");
        long totalJobs = count("SELECT COUNT(*) FROM meal_plan_jobs");
        long succeededJobs = count("SELECT COUNT(*) FROM meal_plan_jobs WHERE status = 'SUCCEEDED'");
        long failedJobs = count("SELECT COUNT(*) FROM meal_plan_jobs WHERE status IN ('FAILED', 'TIMED_OUT')");
        long totalDiary = count("SELECT COUNT(*) FROM food_diary_entries");
        return new Overview(
            totalUsers, activeUsers, lockedUsers, adminUsers, totalFoods,
            totalRag, activeRag, totalJobs, succeededJobs, failedJobs, totalDiary
        );
    }

    public List<UserSummary> users(String q, String status) {
        StringBuilder sql = new StringBuilder("""
            SELECT id, email, display_name, role, status, created_at
            FROM users
            WHERE 1=1
            """);
        List<Object> args = new ArrayList<>();
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            sql.append(" AND (lower(email) LIKE ? OR lower(display_name) LIKE ?) ");
            args.add(like);
            args.add(like);
        }
        if (status != null && !status.isBlank()) {
            String normalized = status.trim().toUpperCase(Locale.ROOT);
            if (!List.of("ACTIVE", "LOCKED").contains(normalized)) {
                throw ApiException.field("status", "Trạng thái phải là ACTIVE hoặc LOCKED.");
            }
            sql.append(" AND status = ? ");
            args.add(normalized);
        }
        sql.append(" ORDER BY created_at DESC, email ASC ");

        return db.query(sql.toString(), (rs, n) -> new UserSummary(
            rs.getObject("id", UUID.class),
            rs.getString("email"),
            rs.getString("display_name"),
            rs.getString("role"),
            rs.getString("status"),
            rs.getTimestamp("created_at").toInstant()
        ), args.toArray());
    }

    @Transactional
    public UserSummary updateUserStatus(Account admin, UUID targetId, UpdateUserStatusRequest req) {
        if (req == null || req.status() == null || !List.of("ACTIVE", "LOCKED").contains(req.status().trim().toUpperCase(Locale.ROOT))) {
            throw ApiException.field("status", "Trạng thái phải là ACTIVE hoặc LOCKED.");
        }
        String newStatus = req.status().trim().toUpperCase(Locale.ROOT);
        if (admin.id().equals(targetId) && "LOCKED".equals(newStatus)) {
            throw new ApiException(400, "SELF_LOCK_FORBIDDEN", "Không thể tự khóa tài khoản quản trị đang đăng nhập.");
        }

        List<UserSummary> rows = db.query("""
            SELECT id, email, display_name, role, status, created_at
            FROM users WHERE id = ? FOR UPDATE
            """, (rs, n) -> new UserSummary(
            rs.getObject("id", UUID.class),
            rs.getString("email"),
            rs.getString("display_name"),
            rs.getString("role"),
            rs.getString("status"),
            rs.getTimestamp("created_at").toInstant()
        ), targetId);
        if (rows.isEmpty()) {
            throw new ApiException(404, "USER_NOT_FOUND", "Không tìm thấy tài khoản.");
        }
        UserSummary current = rows.getFirst();

        if ("ADMIN".equals(current.role()) && "ACTIVE".equals(current.status()) && "LOCKED".equals(newStatus)) {
            long otherActiveAdmins = count("SELECT COUNT(*) FROM users WHERE role = 'ADMIN' AND status = 'ACTIVE' AND id <> ?", targetId);
            if (otherActiveAdmins == 0) {
                throw new ApiException(409, "LAST_ADMIN_PROTECTED", "Không thể khóa quản trị viên hoạt động cuối cùng của hệ thống.");
            }
        }

        db.update("UPDATE users SET status = ? WHERE id = ?", newStatus, targetId);
        if ("LOCKED".equals(newStatus)) {
            sessions.revokeAll(targetId);
        }
        return new UserSummary(current.id(), current.email(), current.displayName(), current.role(), newStatus, current.createdAt());
    }

    public List<AdminFood> foods(String q) {
        if (q != null && !q.isBlank()) {
            String like = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
            return db.query("""
                SELECT id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g,
                       source_title, source_locator, image_url
                FROM food_lookup
                WHERE lower(public.unaccent(name)) LIKE lower(public.unaccent(?))
                   OR lower(id) LIKE ?
                ORDER BY name, id
                """, AdminOpsService::mapFood, like, like);
        }
        return db.query("""
            SELECT id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g,
                   source_title, source_locator, image_url
            FROM food_lookup
            ORDER BY name, id
            """, AdminOpsService::mapFood);
    }

    @Transactional
    public AdminFood createFood(FoodUpsertRequest req) {
        ValidatedFood v = validateFood(req);
        String id = "custom-" + UUID.randomUUID().toString().substring(0, 8);
        db.update("""
            INSERT INTO food_lookup (
                id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g,
                source_title, source_locator, image_url
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, id, v.name(), v.prep(), v.kcal(), v.protein(), v.fat(), v.carb(),
            v.sourceTitle(), v.sourceLocator(), v.imageUrl());
        return new AdminFood(id, v.name(), v.prep(), v.kcal(), v.protein(), v.fat(), v.carb(),
            v.sourceTitle(), v.sourceLocator(), v.imageUrl());
    }

    @Transactional
    public AdminFood updateFood(String id, FoodUpsertRequest req) {
        ValidatedFood v = validateFood(req);
        int updated = db.update("""
            UPDATE food_lookup
            SET name = ?, preparation_state = ?, kcal = ?, protein_g = ?, fat_g = ?, carbohydrate_g = ?,
                source_title = ?, source_locator = ?, image_url = ?
            WHERE id = ?
            """, v.name(), v.prep(), v.kcal(), v.protein(), v.fat(), v.carb(),
            v.sourceTitle(), v.sourceLocator(), v.imageUrl(), id);
        if (updated == 0) {
            throw new ApiException(404, "FOOD_NOT_FOUND", "Không tìm thấy thực phẩm cần cập nhật.");
        }
        return new AdminFood(id, v.name(), v.prep(), v.kcal(), v.protein(), v.fat(), v.carb(),
            v.sourceTitle(), v.sourceLocator(), v.imageUrl());
    }

    @Transactional
    public void deleteFood(String id) {
        int deleted = db.update("DELETE FROM food_lookup WHERE id = ?", id);
        if (deleted == 0) {
            throw new ApiException(404, "FOOD_NOT_FOUND", "Không tìm thấy thực phẩm cần xóa.");
        }
    }

    private record ValidatedFood(
        String name, String prep, BigDecimal kcal, BigDecimal protein, BigDecimal fat, BigDecimal carb,
        String sourceTitle, String sourceLocator, String imageUrl
    ) {}

    private static ValidatedFood validateFood(FoodUpsertRequest req) {
        if (req == null) throw new ApiException(400, "VALIDATION_ERROR", "Thiếu thông tin thực phẩm.");
        String name = req.name() == null ? "" : req.name().trim();
        if (name.isEmpty() || name.length() > 200) {
            throw ApiException.field("name", "Tên thực phẩm không được trống và tối đa 200 ký tự.");
        }
        String prep = req.preparationState() == null ? "" : req.preparationState().trim();
        if (prep.isEmpty()) prep = "Đã chế biến";
        if (prep.length() > 100) {
            throw ApiException.field("preparationState", "Trạng thái chế biến tối đa 100 ký tự.");
        }
        BigDecimal kcal = nonNegative(req.kcalPer100g(), "kcalPer100g", 2000);
        BigDecimal protein = nonNegative(req.proteinPer100g(), "proteinPer100g", 100);
        BigDecimal fat = nonNegative(req.fatPer100g(), "fatPer100g", 100);
        BigDecimal carb = nonNegative(req.carbohydratePer100g(), "carbohydratePer100g", 100);

        String sourceTitle = req.sourceTitle() == null || req.sourceTitle().isBlank()
            ? "Danh mục quản trị NutriPlan"
            : req.sourceTitle().trim();
        String sourceLocator = req.sourceLocator() == null || req.sourceLocator().isBlank()
            ? "Nhập bởi quản trị viên"
            : req.sourceLocator().trim();

        String imageUrl = req.imageUrl() == null ? null : req.imageUrl().trim();
        if (imageUrl != null && imageUrl.isEmpty()) {
            imageUrl = null;
        }
        if (imageUrl != null && !imageUrl.startsWith("/foods/") && !imageUrl.startsWith("https://")) {
            throw ApiException.field("imageUrl", "Đường dẫn ảnh phải bắt đầu bằng /foods/ hoặc https://.");
        }
        return new ValidatedFood(name, prep, kcal, protein, fat, carb, sourceTitle, sourceLocator, imageUrl);
    }

    private static BigDecimal nonNegative(BigDecimal value, String field, int max) {
        if (value == null || value.compareTo(BigDecimal.ZERO) < 0 || value.compareTo(BigDecimal.valueOf(max)) > 0) {
            throw ApiException.field(field, "Giá trị dinh dưỡng trên 100 g phải từ 0 đến " + max + ".");
        }
        return value.setScale(3, RoundingMode.HALF_UP);
    }

    private long count(String sql, Object... args) {
        Long value = db.queryForObject(sql, Long.class, args);
        return value != null ? value : 0L;
    }

    private static AdminFood mapFood(java.sql.ResultSet rs, int rowNum) throws java.sql.SQLException {
        return new AdminFood(
            rs.getString("id"),
            rs.getString("name"),
            rs.getString("preparation_state"),
            rs.getBigDecimal("kcal"),
            rs.getBigDecimal("protein_g"),
            rs.getBigDecimal("fat_g"),
            rs.getBigDecimal("carbohydrate_g"),
            rs.getString("source_title"),
            rs.getString("source_locator"),
            rs.getString("image_url")
        );
    }
}
