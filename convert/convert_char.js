// convert-char.js
const XLSX = require('xlsx');
const fs = require('fs');

// 检查文件是否存在
const excelFile = 'similar_char_questions.xlsx';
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
    // 处理 characters 字段（形近字及正确答案）
    if (row.characters && typeof row.characters === 'string') {
        try {
            // 尝试解析 JSON 格式
            row.characters = JSON.parse(row.characters);
        } catch (e) {
            // 如果是格式如 "拔|拔河,拨|拨动"，转换为数组
            const parts = row.characters.split(',');
            row.characters = parts.map(p => {
                const [char, word] = p.split('|');
                return { char: char.trim(), correctWord: word ? word.trim() : `${char}字` };
            });
        }
    }
    
    // 处理 allBlocks 字段（所有可选字块）
    if (row.allBlocks && typeof row.allBlocks === 'string') {
        try {
            // 尝试解析 JSON 格式
            row.allBlocks = JSON.parse(row.allBlocks);
        } catch (e) {
            // 如果是格式如 "拔,河,拨,动"，转换为数组
            const chars = row.allBlocks.split(',').map(s => s.trim());
            row.allBlocks = chars.map(c => ({ char: c, origin: '' }));
        }
    }
    
    // 处理 leftWords 和 rightWords（兼容旧格式）
    if (row.leftWords && typeof row.leftWords === 'string') {
        row.leftWords = row.leftWords.split(',').map(s => s.trim());
    }
    if (row.rightWords && typeof row.rightWords === 'string') {
        row.rightWords = row.rightWords.split(',').map(s => s.trim());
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
fs.writeFileSync('similar_char_questions.json', jsonLines, 'utf8');

console.log(`✅ 转换完成！`);
console.log(`📁 输出文件: similar_char_questions.json`);
console.log(`📊 共 ${processedData.length} 条数据`);
