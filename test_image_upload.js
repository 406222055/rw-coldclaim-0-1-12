const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const http = require('http');

const API_BASE = 'http://127.0.0.1:18176';
const TEST_IMAGE = path.join(__dirname, 'backend', 'test_evidence.jpg');

function postRequest(path, formData) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port: 18176,
      path: path,
      method: 'POST',
      headers: formData.getHeaders()
    };
    
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    
    req.on('error', reject);
    formData.pipe(req);
  });
}

function getRequest(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    }).on('error', reject);
  });
}

async function runTests() {
  console.log('=== 图片上传功能测试 ===\n');
  
  const randomSuffix = Math.floor(Math.random() * 10000);
  
  const form = new FormData();
  form.append('shipmentNo', `SHIP-API-TEST-${randomSuffix}`);
  form.append('storeName', 'API Test Store');
  form.append('contactName', 'API Tester');
  form.append('eventType', 'temperature');
  form.append('temperatureCelsius', '8.5');
  form.append('requestedAmount', '1500');
  form.append('description', 'API test for image upload functionality with evidence.');
  form.append('images', fs.createReadStream(TEST_IMAGE), { filename: 'evidence.jpg', contentType: 'image/jpeg' });
  
  console.log('1. 测试创建申请并上传图片...');
  const result = await postRequest('/api/claims', form);
  console.log(`   状态码: ${result.status}`);
  
  if (result.status !== 201) {
    console.log(`   错误: ${JSON.stringify(result.body)}`);
    return;
  }
  
  const claim = result.body;
  console.log(`   申请ID: ${claim.id}`);
  console.log(`   图片列表: ${JSON.stringify(claim.images)}`);
  console.log('   ✅ 创建申请并上传图片成功\n');
  
  if (claim.images && claim.images.length > 0) {
    const imageUrl = `${API_BASE}/api/claims/${encodeURIComponent(claim.id)}/images/${encodeURIComponent(claim.images[0])}`;
    console.log(`2. 测试访问图片: ${imageUrl}`);
    const imgResult = await getRequest(imageUrl);
    console.log(`   状态码: ${imgResult.status}`);
    console.log(`   Content-Type: ${imgResult.headers['content-type']}`);
    console.log(`   图片大小: ${imgResult.body.length} bytes`);
    
    if (imgResult.status === 200 && imgResult.body.length > 0) {
      console.log('   ✅ 图片访问成功\n');
    } else {
      console.log('   ❌ 图片访问失败\n');
    }
  }
  
  console.log('3. 验证数据持久化...');
  const claimsResult = await getRequest(`${API_BASE}/api/claims`);
  const claims = JSON.parse(claimsResult.body.toString());
  const found = claims.find(c => c.id === claim.id);
  
  if (found) {
    console.log(`   找到申请: ${found.id}`);
    console.log(`   图片列表: ${JSON.stringify(found.images)}`);
    console.log('   ✅ 数据持久化成功\n');
  } else {
    console.log('   ❌ 未找到申请\n');
  }
  
  console.log('4. 测试访问不存在的图片...');
  const badImageUrl = `${API_BASE}/api/claims/${encodeURIComponent(claim.id)}/images/nonexistent.jpg`;
  const badResult = await getRequest(badImageUrl);
  console.log(`   状态码: ${badResult.status}`);
  if (badResult.status === 404) {
    console.log('   ✅ 不存在的图片正确返回404\n');
  }
  
  console.log('5. 测试上传超过数量限制...');
  const form2 = new FormData();
  form2.append('shipmentNo', `SHIP-LIMIT-TEST-${randomSuffix}`);
  form2.append('storeName', 'Limit Test');
  form2.append('contactName', 'Limit Tester');
  form2.append('eventType', 'temperature');
  form2.append('temperatureCelsius', '8.5');
  form2.append('requestedAmount', '1000');
  form2.append('description', 'Test image limit exceeded.');
  
  for (let i = 0; i < 6; i++) {
    form2.append('images', fs.createReadStream(TEST_IMAGE), { filename: `img${i}.jpg`, contentType: 'image/jpeg' });
  }
  
  const limitResult = await postRequest('/api/claims', form2);
  console.log(`   状态码: ${limitResult.status}`);
  if (limitResult.status === 400) {
    console.log(`   错误信息: ${limitResult.body.error}`);
    console.log('   ✅ 超过数量限制正确返回400\n');
  }
  
  console.log('=== 测试完成 ===');
}

runTests().catch(console.error);
