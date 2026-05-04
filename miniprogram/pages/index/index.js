// pages/index/index.js
const app = getApp()

Page({
  onLoad() {
    // 检查用户是否已选择年级
    const userInfo = app.globalData.userInfo
    
    if (userInfo && userInfo.grade) {
      // 已有年级，直接跳转到首页
      wx.reLaunch({
        url: `/pages/home/home?grade=${userInfo.grade}`
      })
    } else {
      // 跳转到年级选择页
      wx.redirectTo({
        url: '/pages/grade-select/grade-select'
      })
    }
  }
})