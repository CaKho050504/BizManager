# Ke hoach hoan chinh chuc nang BizManager

Tai lieu nay tong hop hien trang BizManager, doi chieu voi cach to chuc chuc nang cua Source_Clean, va de xuat cac hang muc can hoan thien de dua san pham ve dang he thong CRM/SEO/Bao cao day du, de dung, de mo rong.

## 1. Dinh huong san pham

BizManager nen di theo huong he thong quan tri noi bo hien dai:

- Giao dien dang enterprise admin, uu tien bang du lieu, bo loc, thao tac nhanh, drawer chi tiet.
- Khong thiet ke theo kieu landing page hay card trang tri qua nhieu.
- Moi module co workflow ro: danh sach -> loc/tim -> xem chi tiet -> them/sua/xoa -> xuat file -> lich su.
- Ke thua tinh day du cua Source_Clean: CRM, hop dong, SEO, bao cao, phan quyen, cau hinh, popup chon du lieu.
- Chuan hoa tat ca man hinh theo cung mot bo pattern UI de ban va Claude Code co the cung code ma khong lech style.

## 2. Hien trang du an hien co

### Da co nen tang

- Backend .NET API, EF Core, SQL Server.
- Frontend React, TypeScript, Vite, Ant Design, TanStack Query.
- Dang nhap JWT, refresh token, Google login.
- Layout quan tri co menu tren cung, module SEO co submenu.
- Dashboard co thong ke, tu khoa top, bai viet moi, lead moi.
- Khach hang co danh sach, loc, them/sua/xoa, kanban theo trang thai, chi tiet co timeline hoat dong.
- Hop dong co danh sach, loc nang cao, CRUD, chi tiet drawer, ky hop dong bang chu ky.
- SEO keyword co CRUD, category, loc, sap xep.
- SEO article co CRUD, upload anh/video, xem chi tiet, AI generate, loc nang cao.
- Bao cao co overview, customer, contract, SEO, gui email, lap lich gui tu dong.
- Thong bao co popover tren header, doc/xoa/danh dau tat ca.
- Profile co cap nhat thong tin, doi mat khau, avatar.

### Diem con thieu lon

- Chua co module quan tri user/role/permission rieng tren UI.
- Customer contact moi co entity, nhung UI quan ly lien he chua day du.
- Customer activity moi co them nhanh trong modal, chua co trang/task follow-up rieng.
- FileAttachment co entity, nhung chua co trung tam upload/file dinh kem dung chung cho customer, contract, article.
- BaseCode/SystemSetting co entity, nhung chua co man hinh quan ly danh muc va cau hinh.
- AuditLog co entity, nhung chua co ghi log day du va UI xem lich su.
- Territory co route, can hoan thien hierarchy region/territory/sub-territory/area.
- Bao cao can bo sung lich su gui, mau bao cao, export Excel/Word/PDF ro rang hon.
- AI generate can co hang doi, trang thai, retry, log loi, tranh timeout lam hong trai nghiem.

## 3. Chuan UI/UX dung chung

### 3.1. List page

Moi trang danh sach nen co:

- PageHeader gom tieu de, breadcrumb, nut them moi, nut export/import neu co.
- Thanh search nhanh.
- Bo loc nhanh: trang thai, loai, nguoi phu trach, ngay.
- Nut "Nang cao" mo them filter chi tiet.
- Nut "Xoa loc".
- Bang co pagination, loading, empty state, action column.
- Ho tro sap xep: A-Z, Z-A, moi nhat, cu nhat.
- Ho tro chon nhieu dong de xoa/export/cap nhat trang thai.

### 3.2. Detail drawer/page

Moi entity chinh nen co drawer hoac page chi tiet:

- Header gom ma, ten, trang thai, nut sua, xoa, export.
- Tabs: Tong quan, Lien he, Hoat dong, Hop dong/File/Lich su tuy module.
- Timeline cho lich su tuong tac.
- Descriptions cho thong tin tinh.
- Table nho cho danh sach lien quan.
- Lich su thay doi/audit neu co.

### 3.3. Form them/sua

Form nen chia thanh nhom:

- Thong tin chinh.
- Thong tin lien he.
- Phan loai/trang thai.
- Tai chinh/gia tri neu co.
- File/anh/video neu co.
- Ghi chu noi bo.

Tat ca field date dung DatePicker/RangePicker, placeholder ro dang `dd/mm/yyyy`, click la hien calendar.

### 3.4. Popup chon du lieu

Nen lam cac component dung chung:

- CustomerPicker: tim/chon khach hang.
- ContractPicker: tim/chon hop dong.
- ContactPicker: tim/chon nguoi lien he.
- EmployeePicker: tim/chon nhan vien phu trach.
- KeywordPicker: tim/chon tu khoa SEO.

Nguon y tuong nay giong Source_Clean co nhieu popup chon customer/contract, nhung can lam hien dai hon bang Modal/Drawer cua Ant Design.

## 4. Roadmap uu tien

### Phase 1 - Hoan thien CRM loi

Muc tieu: dung duoc cho quy trinh ban hang/tham soc khach hang hang ngay.

- Hoan thien Customer detail thanh drawer/page co tabs.
- Them CRUD CustomerContact:
  - Them/sua/xoa nguoi lien he.
  - Dat lien he chinh.
  - Copy nhanh phone/email.
  - Loc theo phong ban/chuc vu.
- Hoan thien CustomerActivity:
  - Them/sua/xoa hoat dong.
  - Loai hoat dong: call, email, meeting, note, task.
  - Ngay hen follow-up.
  - Trang thai follow-up: chua lam, dang lam, hoan thanh, qua han.
- Them man hinh "Cong viec can lam":
  - Lay tu CustomerActivity co NextFollowUpDate.
  - Loc hom nay, qua han, tuan nay.
  - Danh dau hoan thanh.
- Lien ket customer voi contract trong tab chi tiet.
- Them file dinh kem cho customer.

### Phase 2 - Hoan thien hop dong

Muc tieu: quan ly vong doi hop dong day du.

- Quan ly ContractType tren UI.
- Them file dinh kem hop dong: ban scan, phu luc, bien ban.
- Them lich su thay doi trang thai hop dong.
- Nhac hop dong sap het han qua notification.
- Bo sung trang thai: Draft, PendingApproval, Active, Expired, Cancelled, Renewed.
- Them hanh dong gia han hop dong.
- Export hop dong ra PDF.
- Them mau in hop dong neu can.
- Cho phep loc theo ngay ky, ngay het han, gia tri tu/den, khach hang, loai hop dong.

### Phase 3 - SEO workspace day du

Muc tieu: quan ly tu khoa va bai viet nhu mot quy trinh SEO co trang thai.

- Hoan thien Keyword:
  - CRUD category/nhom tu khoa.
  - Lich su ranking theo thoi gian.
  - Import danh sach keyword tu Excel.
  - Export keyword.
  - Gan tag, priority, nguoi phu trach.
- Hoan thien Article:
  - Trang thai: Draft, Review, Published, Archived.
  - Preview bai viet truoc khi luu/xuat ban.
  - Lich su chinh sua.
  - Upload anh/video dung FileAttachment thay vi chi luu URL.
  - Hien thumbnail/video preview o list va detail.
- AI Generate:
  - Tao hang doi sinh bai.
  - Luu prompt, model, thoi gian, ket qua, loi.
  - Cho retry khi loi/timeout.
  - Cho chon outline, tone, do dai, ngon ngu.
  - Sau khi sinh thanh cong, tao draft va thong bao cho nguoi dung.

### Phase 4 - Bao cao va email

Muc tieu: bao cao gui duoc cho nguoi nhan va co lich su de doi soat.

- Hoan thien modal gui bao cao:
  - Nhap nhieu email bang tag/chip, moi email co nut x de xoa.
  - Validate email tung chip.
  - Chon ky bao cao: ngay, gio, thang, quy, nam, tuy chinh.
  - Chon noi dung: tong quan, khach hang, hop dong, SEO.
  - Chon dinh dang: HTML email, PDF, Excel.
- Them ReportSchedule:
  - Bat/tat lich tu dong.
  - Tan suat: hang ngay, hang tuan, hang thang, hang nam.
  - Gio gui.
  - Danh sach email nhan.
- Them ReportHistory:
  - Thoi gian gui.
  - Nguoi nhan.
  - Trang thai thanh cong/that bai.
  - Noi dung da gui.
  - File PDF/Excel da tao.
- Them nut gui thu/test email.
- Them preview bao cao truoc khi gui.

### Phase 5 - Quan tri he thong

Muc tieu: thay the cac cau hinh hard-code bang man hinh quan tri.

- Module User:
  - Danh sach user.
  - Them/sua/khoa/mo khoa user.
  - Gan role.
  - Reset mat khau.
- Module Role/Permission:
  - CRUD role.
  - Gan quyen theo module/action: view, create, update, delete, export, approve.
  - An/hien menu theo quyen.
- Module BaseCode:
  - CRUD nhom danh muc.
  - CRUD ma danh muc.
  - Dung cho source, industry, customer type, activity type, contract type/status.
- Module SystemSetting:
  - Cau hinh SMTP.
  - Cau hinh AI provider/model.
  - Cau hinh brand/logo.
  - Cau hinh report schedule default.
- Module AuditLog:
  - Xem lich su ai sua cai gi, luc nao.
  - Loc theo user, entity, action, ngay.

### Phase 6 - Territory va nhan su

Muc tieu: quan ly phan vung va nguoi phu trach.

- Hoan thien Region/Territory/SubTerritory/Area.
- Gan customer vao area.
- Gan employee phu trach area.
- Loc customer theo khu vuc.
- Bao cao lead/doanh thu theo khu vuc.
- Them Employee CRUD co ban.

## 5. Danh sach module de xuat trong menu

Menu cap cao nen gom:

- Tong quan
- CRM
  - Khach hang
  - Nguoi lien he
  - Hoat dong/Follow-up
  - Hop dong
- SEO
  - Tu khoa
  - Bai viet
  - Nhom/Category
  - Ranking history
  - AI queue
- Bao cao
  - Dashboard bao cao
  - Gui bao cao email
  - Lich gui tu dong
  - Lich su bao cao
- Khu vuc
  - Region
  - Territory
  - SubTerritory
  - Area
- Quan tri
  - User
  - Role/Permission
  - Danh muc dung chung
  - Cau hinh he thong
  - Audit log

## 6. API nen bo sung

### Customer

- `GET /api/customers/{id}/contacts`
- `POST /api/customers/{id}/contacts`
- `PUT /api/customers/{id}/contacts/{contactId}`
- `DELETE /api/customers/{id}/contacts/{contactId}`
- `PUT /api/customers/{id}/contacts/{contactId}/primary`
- `GET /api/customers/{id}/activities`
- `PUT /api/customers/{id}/activities/{activityId}`
- `DELETE /api/customers/{id}/activities/{activityId}`
- `GET /api/follow-ups`
- `PUT /api/follow-ups/{activityId}/complete`

### Contract

- `GET /api/contracts/types`
- `POST /api/contracts/types`
- `PUT /api/contracts/types/{id}`
- `DELETE /api/contracts/types/{id}`
- `POST /api/contracts/{id}/renew`
- `GET /api/contracts/{id}/history`
- `POST /api/contracts/{id}/attachments`
- `GET /api/contracts/{id}/export/pdf`

### File

- `POST /api/files/upload`
- `GET /api/files/{id}`
- `DELETE /api/files/{id}`
- `GET /api/files/by-entity?entityType=&entityId=`

### Admin

- `GET /api/users`
- `POST /api/users`
- `PUT /api/users/{id}`
- `PUT /api/users/{id}/status`
- `GET /api/roles`
- `POST /api/roles`
- `PUT /api/roles/{id}`
- `PUT /api/roles/{id}/permissions`
- `GET /api/base-codes/groups`
- `GET /api/base-codes`
- `POST /api/base-codes`
- `GET /api/settings`
- `PUT /api/settings/{key}`
- `GET /api/audit-logs`

### Report

- `GET /api/reports/history`
- `GET /api/reports/history/{id}`
- `POST /api/reports/preview`
- `POST /api/reports/export/pdf`
- `POST /api/reports/export/excel`
- `POST /api/reports/send-test-email`

### SEO AI

- `POST /api/seo/articles/generate-jobs`
- `GET /api/seo/articles/generate-jobs`
- `GET /api/seo/articles/generate-jobs/{id}`
- `POST /api/seo/articles/generate-jobs/{id}/retry`
- `DELETE /api/seo/articles/generate-jobs/{id}`

## 7. Quy uoc thiet ke frontend

- Dung Ant Design components truoc khi custom CSS.
- Bang du lieu dung `size="middle"` hoac `size="small"` voi man hinh co nhieu cot.
- Drawer chi tiet nen rong 720-960px cho entity phuc tap.
- Modal form nen rong 720-900px, chia Row/Col.
- Tat ca action nguy hiem phai co Popconfirm/Modal.confirm.
- Tat ca request co loading va error message ro.
- Ngay thang hien thi `DD/MM/YYYY`, ngay gio `DD/MM/YYYY HH:mm`.
- Tien VND dung formatter chung.
- Tag mau thong nhat cho status.
- Khong de text bi tran trong button/table; cot dai can ellipsis/tooltip.
- Khong dung text mojibake; can dam bao file luu UTF-8.

## 8. Viec can lam ngay tiep theo

Thu tu de xuat:

1. Sua/kiem tra lai encoding tieng Viet trong cac file dang bi loi hien thi.
2. Hoan thien Customer detail thanh Drawer co tabs.
3. Them CRUD CustomerContact.
4. Tach CustomerActivity thanh tab rieng, co sua/xoa/hoan thanh follow-up.
5. Them module Follow-up/Cong viec can lam.
6. Hoan thien FileAttachment upload/preview dung chung.
7. Them ContractType UI va attachment hop dong.
8. Them ReportHistory va preview bao cao truoc khi gui.
9. Them Admin menu: User, Role, Permission, BaseCode, Setting.
10. Chuyen AI generate sang job/queue de khong timeout request.

## 9. Tieu chi hoan thanh MVP

MVP nen du cac diem sau:

- Dang nhap/dang xuat on dinh.
- Dashboard hien so lieu that.
- Khach hang CRUD day du, co lien he, hoat dong, follow-up.
- Hop dong CRUD day du, co nhac sap het han va file dinh kem.
- SEO keyword/article CRUD day du, co AI generate on dinh.
- Bao cao xem duoc, gui email duoc, xuat PDF/Excel duoc.
- Thong bao hien dung su kien quan trong.
- User/role/permission co the quan tri duoc.
- Tat ca man hinh co search/filter/sort/pagination.
- Loi API hien message de hieu, backend co log ro.

## 10. Ghi chu phoi hop voi Claude Code

- Truoc khi code moi, moi nguoi nen chon mot module rieng de tranh sua cung file.
- Neu sua chung frontend layout/router, can trao doi truoc.
- Neu them entity/migration, can thong bao ten migration va muc dich.
- Khong commit secret/API key vao `appsettings.json`.
- Khi xong mot module, cap nhat checklist trong file nay hoac tach thanh issue/task rieng.
