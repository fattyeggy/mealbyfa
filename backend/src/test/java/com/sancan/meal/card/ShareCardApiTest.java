package com.sancan.meal.card;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sancan.meal.system.user.dal.dataobject.AdminUserDO;
import com.sancan.meal.system.user.dal.mapper.AdminUserMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ShareCardApiTest {

    private static final AtomicInteger SEQ = new AtomicInteger();

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private AdminUserMapper adminUserMapper;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private String token;

    @BeforeEach
    void setUp() throws Exception {
        if (adminUserMapper.selectByUsername("admin") == null) {
            AdminUserDO user = new AdminUserDO();
            user.setUsername("admin");
            user.setPassword(passwordEncoder.encode("admin123"));
            user.setNickname("超级管理员");
            user.setRole("SUPER_ADMIN");
            user.setStatus(0);
            adminUserMapper.insert(user);
        }
        token = call(post("/admin/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("username", "admin", "password", "admin123"))))
                .path("data").path("token").asText();
    }

    @Test
    @DisplayName("从做菜记录发布对外餐卡：免登录可读、含风味批注与反焦虑实话、隔离秘方与步骤、GIFT 不可枚举")
    void publishAndPublicReadIsolation() throws Exception {
        int n = SEQ.incrementAndGet();
        long chickenId = createIngredient("餐卡鸡胸" + n, "PROTEIN", "120", "22.5", "0", "2", "无");
        long breadId = createIngredient("餐卡恰巴塔" + n, "STAPLE", "240", "8", "48", "1", "麸质");
        long secretSoyId = createIngredient("秘制腌料" + n, "OTHER", "60", "8", "5", "0", "大豆");

        long dishId = data(admin(post("/admin/meal/dishes"), Map.of(
                "name", "鸡胸芝士帕尼尼" + n,
                "category", "主食",
                "reheatMethod", "空气炸锅 180°C 6 分钟",
                "extraAllergens", "乳制品",
                "status", 0))).asLong();

        long recordId = data(admin(post("/admin/meal/cook-records"),
                Map.of("title", "鸡胸芝士帕尼尼" + n, "dishId", dishId))).asLong();

        byte[] coverBytes = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x10, 0x20, 0x30};
        byte[] stepBytes = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0x44, 0x55, 0x66};
        long coverPhotoId = data(admin(multipart("/admin/meal/cook-records/" + recordId + "/photos")
                .file(new MockMultipartFile("file", "cover.jpg", "image/jpeg", coverBytes)))).asLong();
        long stepPhotoId = data(admin(multipart("/admin/meal/cook-records/" + recordId + "/photos")
                .file(new MockMultipartFile("file", "step.jpg", "image/jpeg", stepBytes)))).asLong();

        String secretStepText = "SECRET_MARINADE_30G_SOY_RECIPE";
        Map<String, Object> content = new LinkedHashMap<>();
        content.put("portions", 2);
        content.put("ingredients", List.of(
                Map.of("key", "i1", "ingredientId", chickenId, "rawG", new BigDecimal("300"), "componentKey", "meat"),
                Map.of("key", "i2", "ingredientId", breadId, "rawG", new BigDecimal("220"), "componentKey", "bread"),
                Map.of("key", "i3", "ingredientId", secretSoyId, "rawG", new BigDecimal("40"), "componentKey", "sauce")
        ));
        content.put("components", List.of(
                Map.of("key", "meat", "name", "慢煮鸡胸肉", "role", "PROTEIN", "cookedG", new BigDecimal("280")),
                Map.of("key", "bread", "name", "无油恰巴塔", "role", "STAPLE", "cookedG", new BigDecimal("220")),
                Map.of("key", "sauce", "name", "轻乳化酱汁", "role", "SAUCE", "cookedG", new BigDecimal("60"))
        ));
        content.put("steps", List.of(
                Map.of("key", "s1", "text", secretStepText, "heat", "小火", "durationSec", 600, "photoIds", List.of(stepPhotoId))
        ));

        data(admin(put("/admin/meal/cook-records/" + recordId), Map.of(
                "title", "鸡胸芝士帕尼尼" + n,
                "dishId", dishId,
                "content", content)));

        // 跨记录偷照片必须被拒绝
        long otherRecordId = data(admin(post("/admin/meal/cook-records"), Map.of("title", "别锅" + n))).asLong();
        long otherPhotoId = data(admin(multipart("/admin/meal/cook-records/" + otherRecordId + "/photos")
                .file(new MockMultipartFile("file", "other.jpg", "image/jpeg", stepBytes)))).asLong();
        JsonNode stolen = call(admin(post("/admin/meal/cook-records/" + recordId + "/share-card"), Map.of(
                "cardCode", "s" + n,
                "coverPhotoId", otherPhotoId)));
        assertThat(stolen.path("code").asInt()).isNotZero();

        // 正常发布 GIFT 餐卡
        String code = "panini" + n;
        String flavorNote = "75% 水合恰巴塔冷冻直取，180°C 烤 6 分钟壳脆芯软";
        String honestQuote = "把蛋白吃舒服了，晚上的冰可乐才喝得心安理得";
        String reheatDetail = "表面喷少许水，空气炸锅 180°C 复烤 6 分钟，冷藏 24h 内食用";
        JsonNode pub = data(admin(post("/admin/meal/cook-records/" + recordId + "/share-card"), Map.ofEntries(
                Map.entry("cardCode", code),
                Map.entry("batchNo", "#001 · v2"),
                Map.entry("title", "鸡胸芝士帕尼尼"),
                Map.entry("coverPhotoId", coverPhotoId),
                Map.entry("photoPosY", 32),
                Map.entry("reheatBadge", "180°C · 6min"),
                Map.entry("reheatDetail", reheatDetail),
                Map.entry("flavorNote", flavorNote),
                Map.entry("honestQuote", honestQuote),
                Map.entry("sceneTag", "GIFT"))));
        assertThat(pub.path("cardCode").asText()).isEqualTo(code);
        assertThat(pub.path("weightG").asInt()).isEqualTo(280);

        // 不带任何 Token 访问公开详情与封面照
        MvcResult publicRes = mockMvc.perform(get("/app/cards/" + code)).andReturn();
        assertThat(publicRes.getResponse().getStatus()).isEqualTo(200);
        String rawJson = publicRes.getResponse().getContentAsString();
        JsonNode card = objectMapper.readTree(rawJson).path("data");

        assertThat(card.path("title").asText()).isEqualTo("鸡胸芝士帕尼尼");
        assertThat(card.path("reheatDetail").asText()).isEqualTo(reheatDetail);
        assertThat(card.path("flavorNote").asText()).isEqualTo(flavorNote);
        assertThat(card.path("honestQuote").asText()).isEqualTo(honestQuote);
        assertThat(card.path("photoPosY").asInt()).isEqualTo(32);
        assertThat(card.path("weightG").asInt()).isEqualTo(280);
        assertThat(card.path("kcal").asInt()).isGreaterThan(0);
        assertThat(card.path("components")).hasSize(3);
        assertThat(card.path("components").get(0).path("roleLabel").asText()).isEqualTo("主料");
        assertThat(card.path("coverPhotoDataUrl").asText()).startsWith("data:image/jpeg;base64,");
        assertThat(card.path("allergens").asText()).contains("麸质").contains("乳制品").doesNotContain("无");

        // 脱敏校验：绝不泄露原始食材生重配方、步骤文本、步骤照片或内部成本字段
        assertThat(rawJson).doesNotContain(secretStepText);
        assertThat(rawJson).doesNotContain("秘制腌料");
        assertThat(rawJson).doesNotContain("rawG");
        assertThat(rawJson).doesNotContain("steps");
        assertThat(rawJson).doesNotContain("cost");
        assertThat(card.has("coverPhotoId")).isFalse();

        // 公开二进制封面照接口（返回的是封面图而非步骤图）
        MvcResult photoRes = mockMvc.perform(get("/app/cards/" + code + "/photo")).andReturn();
        assertThat(photoRes.getResponse().getStatus()).isEqualTo(200);
        assertThat(photoRes.getResponse().getContentAsByteArray()).isEqualTo(coverBytes);
        assertThat(photoRes.getResponse().getContentAsByteArray()).isNotEqualTo(stepBytes);

        // GIFT 卡不会出现在 HOME_KITCHEN 列表，直接传 sceneTag=GIFT 也会被拒绝枚举
        JsonNode homeList = data(get("/app/cards").param("sceneTag", "HOME_KITCHEN"));
        assertThat(homeList.toString()).doesNotContain(code);
        JsonNode giftEnum = call(get("/app/cards").param("sceneTag", "GIFT"));
        assertThat(giftEnum.path("code").asInt()).isNotZero();
    }

    private long createIngredient(String name, String component, String kcal, String protein,
                                  String carb, String fat, String allergens) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name);
        body.put("category", "测试");
        body.put("purchaseUnit", "kg");
        body.put("usageUnit", "g");
        body.put("conversionRate", 1000);
        body.put("edibleRate", 1);
        body.put("movingAvgPrice", new BigDecimal("20"));
        body.put("componentType", component);
        body.put("kcalPer100g", new BigDecimal(kcal));
        body.put("proteinPer100g", new BigDecimal(protein));
        body.put("carbPer100g", new BigDecimal(carb));
        body.put("fatPer100g", new BigDecimal(fat));
        body.put("allergens", allergens);
        body.put("status", 0);
        return data(admin(post("/admin/meal/ingredients"), body)).asLong();
    }

    private MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder builder) {
        return builder.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    private MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder builder, Object body) throws Exception {
        return admin(builder).contentType(MediaType.APPLICATION_JSON).content(json(body));
    }

    private JsonNode call(MockHttpServletRequestBuilder builder) throws Exception {
        MvcResult result = mockMvc.perform(builder).andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString());
    }

    private JsonNode data(MockHttpServletRequestBuilder builder) throws Exception {
        JsonNode root = call(builder);
        assertThat(root.path("code").asInt()).as("接口返回异常: " + root).isZero();
        return root.path("data");
    }

    private String json(Object body) throws Exception {
        return objectMapper.writeValueAsString(body);
    }
}
