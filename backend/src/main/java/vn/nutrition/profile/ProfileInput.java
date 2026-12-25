package vn.nutrition.profile;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;

public record ProfileInput(
    @NotNull @Min(0) Integer expectedVersion,
    @NotNull(message="Vui lòng nhập ngày sinh.") LocalDate birthDate,
    @NotNull @Pattern(regexp="MALE|FEMALE",message="Vui lòng chọn nhóm dùng cho công thức.") String sexForFormula,
    @NotNull @DecimalMin(value="0",inclusive=false,message="Chiều cao phải lớn hơn 0.") @DecimalMax(value="300",message="Chiều cao không vượt quá 300 cm.") @Digits(integer=3,fraction=3) BigDecimal heightCm,
    @NotNull @DecimalMin(value="0",inclusive=false,message="Cân nặng phải lớn hơn 0.") @DecimalMax(value="500",message="Cân nặng không vượt quá 500 kg.") @Digits(integer=3,fraction=3) BigDecimal weightKg,
    @NotNull @Pattern(regexp="SEDENTARY|LIGHT|MODERATE|ACTIVE|VERY_ACTIVE") String activityLevel,
    @NotNull @Pattern(regexp="MAINTAIN|LOSE|GAIN|MUSCLE") String goal,
    @DecimalMin(value="0",inclusive=false,message="Cân nặng mục tiêu phải lớn hơn 0.") @DecimalMax(value="500",message="Cân nặng mục tiêu không vượt quá 500 kg.") @Digits(integer=3,fraction=3) BigDecimal targetWeightKg
) {
    public ProfileInput(Integer expectedVersion, LocalDate birthDate, String sexForFormula, BigDecimal heightCm,
                        BigDecimal weightKg, String activityLevel, String goal) {
        this(expectedVersion, birthDate, sexForFormula, heightCm, weightKg, activityLevel, goal, null);
    }
}
