// convert-pinyin.js
const XLSX = require('xlsx');
const fs = require('fs');

// 检查文件是否存在
const excelFile = 'pinyin_questions.xlsx';
if (!fs.existsSync(excelFile)) {
    console.error(`❌ 找不到文件: ${excelFile}`);
    console.log('请确保 Excel 文件在当前目录下');
    process.exit(1);
}

console.log('📖 正在读取 Excel 文件...');

// 读取 Excel 文件
const workbook = XLSX.readFile(excelFile);
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const data = XLSX.utils.sheet_to_json(sheet);

console.log(`📊 读取到 ${data.length} 条数据`);

// 处理数据
const processedData = data.map(row => {
    // 处理 options 字段（选项）
    if (typeof row.options === 'string') {
        try {
            // 尝试解析 JSON 格式
            row.options = JSON.parse(row.options);
        } catch (e) {
            // 如果是逗号分隔的字符串，转换为数组
            row.options = row.options.split(',').map(s => s.trim());
        }
    }
    
    // 处理 tags 字段（标签）
    if (row.tags && typeof row.tags === 'string') {
        try {
            row.tags = JSON.parse(row.tags);
        } catch (e) {
            row.tags = row.tags.split(',').map(s => s.trim());
        }
    }
    
    // 确保 correctIndex 是数字
    if (row.correctIndex !== undefined) {
        row.correctIndex = parseInt(row.correctIndex);
    }
    
    // 确保 grade 是数字
    if (row.grade !== undefined) {
        row.grade = parseInt(row.grade);
    }
    
    // 确保 difficulty 是数字
    if (row.difficulty !== undefined) {
        row.difficulty = parseInt(row.difficulty);
    }
    
    return row;
});

// 输出 JSON Lines 格式（每行一个 JSON 对象）
const jsonLines = processedData.map(item => JSON.stringify(item)).join('\n');
fs.writeFileSync('pinyin_questions.json', jsonLines, 'utf8');

console.log(`✅ 转换完成！`);
console.log(`📁 输出文件: pinyin_questions.json`);
console.log(`📊 共 ${processedData.length} 条数据`);