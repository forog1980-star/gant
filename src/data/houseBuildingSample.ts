import { ProjectData } from '../types/gantt';
import { DEFAULT_ROLES, DEFAULT_TASK_COLUMNS, parseGanXml } from '../engine/io';
import { todayISO } from '../engine/calendar';
import { recalculateProject } from '../engine/scheduler';

/**
 * معادل فارسی پروژه نمونه ساخت ساختمان (HouseBuildingSample.gan)
 * تمامی ساختار فعالیت‌ها، وابستگی‌ها، منابع، تخصیص‌ها و مرخصی‌ها حفظ شده است.
 */
export const HOUSE_BUILDING_GAN_XML = `<?xml version="1.0" encoding="UTF-8"?><project name="پروژه ساخت ساختمان مسکونی" company="نمونه گانت‌پروژه" webLink="https://ganttproject.biz" view-date="2026-11-25" view-index="0" version="3.4.3401" locale="fa">
    <description>برنامه زمان‌بندی نمونه ساخت یک ساختمان مسکونی شامل مراحل طراحی معماری، طراحی داخلی، عملیات اجرایی و نازک‌کاری و دکوراسیون نهایی.</description>
    <view zooming-state="default:2" id="gantt-chart"/>
    <calendars>
        <day-types>
            <day-type id="0"/>
            <day-type id="1"/>
            <default-week id="1" name="default" sun="0" mon="0" tue="0" wed="0" thu="1" fri="1" sat="0"/>
            <only-show-weekends value="false"/>
            <overriden-day-types/>
            <days/>
        </day-types>
        <date year="2027" month="2" date="11" type="HOLIDAY">پیروزی انقلاب اسلامی</date>
        <date year="2027" month="3" date="20" type="HOLIDAY">روز ملی شدن صنعت نفت</date>
        <date year="2027" month="3" date="21" type="HOLIDAY">عید نوروز (روز اول)</date>
        <date year="2027" month="3" date="22" type="HOLIDAY">عید نوروز (روز دوم)</date>
        <date year="2027" month="3" date="23" type="HOLIDAY">عید نوروز (روز سوم)</date>
        <date year="2027" month="3" date="24" type="HOLIDAY">عید نوروز (روز چهارم)</date>
    </calendars>
    <tasks empty-milestones="true">
        <taskproperties>
            <taskproperty id="tpc0" name="انجام شده" type="custom" valuetype="boolean" defaultvalue="false"/>
        </taskproperties>
        <task id="0" uid="11366eb6d1e34238866b347d1f40062d" name="طراحی معماری" color="#3b82f6" meeting="false" start="2026-11-28" duration="25" complete="85" expand="true">
            <customproperty taskproperty-id="tpc0" value="false"/>
            <task id="9" uid="5fd8ed5da21241e99a89179e6edb4fe1" name="تهیه پیش‌طرح معماری" color="#3b82f6" meeting="false" start="2026-11-28" duration="10" complete="100" expand="true">
                <depend id="10" type="2" difference="0" hardness="Strong"/>
                <depend id="12" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="true"/>
            </task>
            <task id="10" uid="73abfcd7ce684c55a742d8fca3514c92" name="تهیه نقشه‌ها و مدارک اجرایی" color="#e11d48" meeting="false" start="2026-12-12" duration="15" complete="75" thirdDate="2022-02-24" thirdDate-constraint="0" expand="true">
                <depend id="17" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="17" uid="b4f64881ec3e4ef482a6f77b18886bea" name="تأیید نهایی طرح معماری" color="#0f172a" meeting="true" start="2027-01-02" duration="0" complete="0" expand="true" cost-manual-value="0" cost-calculated="false">
                <depend id="1" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
        </task>
        <task id="11" uid="31e801fd4a7c4a15865a6cbb69ddc48f" name="طراحی داخلی" color="#0ea5e9" meeting="false" start="2026-12-12" duration="10" complete="33" expand="true">
            <depend id="6" type="2" difference="0" hardness="Strong"/>
            <customproperty taskproperty-id="tpc0" value="false"/>
            <task id="12" uid="cea0fd324a3f45eabb60758bde36e3d7" name="پیش‌طراحی فضاهای داخلی" color="#0ea5e9" meeting="false" start="2026-12-12" duration="5" complete="100" expand="true">
                <depend id="13" type="2" difference="0" hardness="Strong"/>
                <depend id="14" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="true"/>
            </task>
            <task id="13" uid="2cfba44e55b54f0988e5be3b81bd4640" name="انتخاب مبلمان و چیدمان" color="#0ea5e9" meeting="false" start="2026-12-19" duration="5" complete="0" expand="true">
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="14" uid="9b2204155e774ec5bef1c75a37a0d85e" name="برنامه‌ریزی تجهیزات و لوازم" color="#0ea5e9" meeting="false" start="2026-12-19" duration="5" complete="0" expand="true">
                <notes>تجهیزات توکار، آشپزخانه، ماشین لباسشویی، خشک‌کن و لوازم خانگی</notes>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
        </task>
        <task id="7" uid="daf2bf8e7e384aa7ad0af36b53be3a24" name="فاز عملیات ساختمانی" color="#2563eb" meeting="false" start="2027-01-02" duration="75" complete="0" expand="true" cost-manual-value="0" cost-calculated="true">
            <depend id="20" type="2" difference="0" hardness="Strong"/>
            <customproperty taskproperty-id="tpc0" value="false"/>
            <task id="1" uid="eb8213177e044b4889e7f7936605369b" name="اجرای فونداسیون و پی‌سازی" color="#2563eb" meeting="false" start="2027-01-02" duration="15" complete="0" expand="true">
                <depend id="2" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="2" uid="5c1d833760da4b62b7e38aeed0a8bc31" name="ساخت طبقه همکف" color="#2563eb" meeting="false" start="2027-01-23" duration="20" complete="0" expand="true">
                <depend id="4" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="4" uid="3cdccc3209c44904b949d953b5f4f612" name="ساخت طبقه اول" color="#2563eb" meeting="false" start="2027-02-20" duration="20" complete="0" expand="true">
                <depend id="5" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="5" uid="74e003b6937246a3846270c81cb69d5d" name="اجرای سقف و بام" color="#2563eb" meeting="false" start="2027-03-27" duration="10" complete="0" expand="true">
                <depend id="18" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="16" uid="ba7342cf332b4f86865ce3fb90dd3671" name="اتصال انشعابات و تأسیسات" color="#0d9488" meeting="false" start="2027-04-10" duration="10" complete="0" expand="true" cost-manual-value="0" cost-calculated="true">
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="18" uid="f256375e17da470eb0e444b2997efdb0" name="اتمام سفت‌کاری ساختمان" color="#0f172a" meeting="true" start="2027-04-10" duration="0" complete="0" expand="true" cost-manual-value="0" cost-calculated="false">
                <depend id="6" type="2" difference="0" hardness="Strong"/>
                <depend id="16" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
        </task>
        <task id="8" uid="35218b8e0a38431dbd0e95a47783c674" name="فاز دکوراسیون و نازک‌کاری" color="#d97706" meeting="false" start="2027-04-10" duration="10" complete="0" expand="true" cost-manual-value="0" cost-calculated="true">
            <customproperty taskproperty-id="tpc0" value="false"/>
            <task id="6" uid="63997695198e471285808b788ac7656d" name="نقاشی و پوشش دیوارها" color="#d97706" meeting="false" start="2027-04-10" duration="5" complete="0" expand="true" cost-manual-value="0" cost-calculated="true">
                <depend id="15" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="15" uid="239f6e24a17d40a3a74f5a9d6ea85165" name="نصب مبلمان و تجهیزات نهایی" color="#d97706" meeting="false" start="2027-04-17" duration="3" complete="0" expand="true" cost-manual-value="0" cost-calculated="true">
                <depend id="20" type="2" difference="0" hardness="Strong"/>
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
            <task id="20" uid="48fd540f238144cc9782579742c3b575" name="تحویل پروژه و سکونت" color="#0f172a" meeting="true" start="2027-04-24" duration="0" complete="0" expand="true" cost-manual-value="0" cost-calculated="false">
                <customproperty taskproperty-id="tpc0" value="false"/>
            </task>
        </task>
    </tasks>
    <resources>
        <resource id="1" name="فرهاد راد" function="Default:1" contacts="farhad@housebuild.example" phone="09123454560">
            <rate name="standard" value="80"/>
        </resource>
        <resource id="0" name="بهرام کریمی" function="4" contacts="bahram@housebuild.example" phone="09124353567">
            <rate name="standard" value="40"/>
        </resource>
        <resource id="2" name="آرش نوری" function="0" contacts="arash@studio.example" phone="09129059056">
            <rate name="standard" value="1000"/>
        </resource>
        <resource id="3" name="رضا احمدی" function="1" contacts="" phone="09127897897">
            <rate name="standard" value="50"/>
        </resource>
        <resource id="4" name="پیمان حسینی" function="1" contacts="" phone="09127897856">
            <rate name="standard" value="50"/>
        </resource>
        <resource id="5" name="جواد محمدی" function="1" contacts="" phone="09126776644">
            <rate name="standard" value="50"/>
        </resource>
        <resource id="6" name="سعید شریفی" function="2" contacts="" phone="09127896788">
            <rate name="standard" value="100"/>
        </resource>
    </resources>
    <allocations>
        <allocation task-id="9" resource-id="1" function="Default:1" responsible="false" load="50.0"/>
        <allocation task-id="12" resource-id="1" function="Default:1" responsible="true" load="100.0"/>
        <allocation task-id="13" resource-id="1" function="Default:1" responsible="true" load="100.0"/>
        <allocation task-id="14" resource-id="1" function="Default:1" responsible="true" load="50.0"/>
        <allocation task-id="15" resource-id="1" function="Default:1" responsible="true" load="100.0"/>
        <allocation task-id="1" resource-id="0" function="4" responsible="false" load="100.0"/>
        <allocation task-id="16" resource-id="0" function="4" responsible="true" load="100.0"/>
        <allocation task-id="9" resource-id="2" function="0" responsible="true" load="100.0"/>
        <allocation task-id="10" resource-id="2" function="0" responsible="true" load="100.0"/>
        <allocation task-id="12" resource-id="2" function="0" responsible="false" load="50.0"/>
        <allocation task-id="14" resource-id="2" function="0" responsible="false" load="50.0"/>
        <allocation task-id="1" resource-id="3" function="1" responsible="false" load="100.0"/>
        <allocation task-id="2" resource-id="3" function="1" responsible="false" load="100.0"/>
        <allocation task-id="4" resource-id="3" function="1" responsible="false" load="100.0"/>
        <allocation task-id="5" resource-id="3" function="5" responsible="false" load="100.0"/>
        <allocation task-id="6" resource-id="3" function="1" responsible="false" load="100.0"/>
        <allocation task-id="15" resource-id="3" function="1" responsible="false" load="100.0"/>
        <allocation task-id="2" resource-id="4" function="1" responsible="false" load="100.0"/>
        <allocation task-id="4" resource-id="4" function="1" responsible="false" load="100.0"/>
        <allocation task-id="16" resource-id="4" function="1" responsible="false" load="100.0"/>
        <allocation task-id="6" resource-id="4" function="1" responsible="false" load="100.0"/>
        <allocation task-id="1" resource-id="5" function="1" responsible="false" load="100.0"/>
        <allocation task-id="2" resource-id="5" function="1" responsible="false" load="100.0"/>
        <allocation task-id="4" resource-id="5" function="1" responsible="false" load="100.0"/>
        <allocation task-id="6" resource-id="5" function="1" responsible="false" load="100.0"/>
        <allocation task-id="1" resource-id="6" function="2" responsible="true" load="100.0"/>
        <allocation task-id="2" resource-id="6" function="2" responsible="true" load="100.0"/>
        <allocation task-id="4" resource-id="6" function="2" responsible="true" load="100.0"/>
        <allocation task-id="5" resource-id="6" function="2" responsible="true" load="100.0"/>
        <allocation task-id="6" resource-id="6" function="2" responsible="true" load="100.0"/>
    </allocations>
    <vacations>
        <vacation start="2026-12-27" end="2026-12-29" resourceid="1"/>
    </vacations>
    <previous/>
    <roles roleset-name="Default"/>
    <roles>
        <role id="0" name="معمار"/>
        <role id="1" name="بنّا"/>
        <role id="2" name="سرکارگر"/>
        <role id="3" name="دکوراتور"/>
        <role id="4" name="اپراتور بیل مکانیکی"/>
        <role id="5" name="سقف‌کار"/>
    </roles>
</project>`;

export function createSampleProject(): ProjectData {
  return parseGanXml(HOUSE_BUILDING_GAN_XML);
}

export function createBlankProject(params: {
  name: string;
  company: string;
  description: string;
  weekends: boolean[];
  onlyShowWeekends: boolean;
  mode?: 'simple' | 'pro';
  extraRoles?: string[];
}): ProjectData {
  const start = todayISO();
  const mode = params.mode ?? 'pro';
  const baseRoles =
    mode === 'simple'
      ? [{ id: 'Default:0', name: 'نامشخص' }]
      : params.extraRoles && params.extraRoles.length > 0
        ? [
            { id: 'Default:0', name: 'نامشخص' },
            { id: 'Default:1', name: 'مدیر پروژه' },
            ...params.extraRoles
              .filter((r) => r !== 'مدیر پروژه' && r !== 'نامشخص')
              .map((r, idx) => ({ id: `role-init-${idx + 1}`, name: r })),
          ]
        : [...DEFAULT_ROLES];

  const base: ProjectData = {
    name: params.name.trim() || 'پروژه جدید',
    company: params.company.trim(),
    webLink: '',
    description: params.description.trim(),
    viewDate: start,
    mode,
    calendar: {
      weekends: params.weekends,
      onlyShowWeekends: params.onlyShowWeekends,
      events: [],
    },
    tasks: [
      {
        id: 1,
        uid: 'task-1',
        name: 'فعالیت اولیه',
        parentId: null,
        order: 0,
        expanded: true,
        startDate: start,
        endDate: start,
        displayEndDate: start,
        duration: 5,
        isMilestone: false,
        completion: 0,
        priority: 'NORMAL',
        color: '#2563eb',
        notes: '',
        webLink: '',
        earliestStart: null,
        earliestStartEnabled: false,
        costManualValue: 0,
        costCalculated: true,
        calculatedCost: 0,
        isCritical: false,
        slack: 0,
        isSummary: false,
        outlineNumber: '1',
        depth: 0,
        customValues: {},
      },
    ],
    dependencies: [],
    roles: baseRoles,
    resources: [],
    allocations: [],
    baselines: [],
    activeBaselineId: null,
    customColumns: [],
    taskColumns: DEFAULT_TASK_COLUMNS.map((c) => ({ ...c })),
    criticalPathEnabled: false,
    zoomLevel: 2,
    activeFilter: 'all',
  };
  return recalculateProject(base);
}
