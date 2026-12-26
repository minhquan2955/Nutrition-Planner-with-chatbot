package vn.nutrition.rag;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

final class LexicalQueryBuilder {
    private static final Pattern MARKS = Pattern.compile("\\p{M}+");
    private static final Pattern WORD = Pattern.compile("\\b[a-z0-9]{2,40}\\b");
    private static final Pattern CODE = Pattern.compile(
        "\\b(?:ma(?:\\s+thuc\\s+pham)?|(?:food\\s+)?code)\\s*[:#]?\\s*([0-9]{3,8})\\b");
    private static final Set<String> STOP = Set.of(
        "bao", "nhieu", "co", "la", "cua", "cho", "toi", "minh", "gi", "nao", "dau", "khong",
        "theo", "trong", "tren", "mot", "va", "voi", "ve", "duoc", "o", "hay", "ma",
        "what", "which", "how", "much", "many", "is", "are", "the", "a", "an", "in", "on",
        "per", "of", "for", "does", "do", "to", "and", "with", "code", "g", "mg", "kg", "ml");

    record Query(List<String> terms, String code) {}

    static String singleCode(String input) {
        String code = build(input).code();
        if (code.isEmpty()) return "";
        // A comparison may mention multiple codes, including “mã 1013 và 1014”.
        return Pattern.compile("\\b[0-9]{3,8}\\b").matcher(input).results()
            .anyMatch(m -> !m.group().equals(code) && !input.substring(m.end()).matches("(?is)^\\s*(?:g|gam|ml|kcal)\\b.*"))
            ? "" : code;
    }

    static Query build(String input) {
        String folded = MARKS.matcher(Normalizer.normalize(input.toLowerCase(Locale.ROOT),
            Normalizer.Form.NFD)).replaceAll("").replace('đ', 'd');
        var code = CODE.matcher(folded);
        String exact = code.find() ? code.group(1) : "";
        var terms = WORD.matcher(folded).results()
            .map(match -> match.group())
            .filter(term -> !STOP.contains(term) && (term.equals(exact) || term.chars().anyMatch(Character::isLetter)))
            .distinct().limit(24).sorted().toList();
        return new Query(terms.contains(exact) || exact.isEmpty() ? terms :
            java.util.stream.Stream.concat(java.util.stream.Stream.of(exact), terms.stream()).limit(24).toList(), exact);
    }
}
