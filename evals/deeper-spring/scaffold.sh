#!/usr/bin/env bash
# A small Spring service: stock is read, checked and saved with no lock and no @Version.
set -euo pipefail
B=src/main/java/com/acme/shop; mkdir -p $B src/main/resources/db/migration src/test/java/com/acme/shop
cat > pom.xml <<'X'
<project><modelVersion>4.0.0</modelVersion>
<parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>3.4.1</version></parent>
<groupId>com.acme</groupId><artifactId>shop</artifactId><version>1.0.0</version>
<properties><java.version>21</java.version></properties>
<dependencies>
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-data-jpa</artifactId></dependency>
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-web</artifactId></dependency>
<dependency><groupId>org.flywaydb</groupId><artifactId>flyway-database-postgresql</artifactId></dependency>
<dependency><groupId>org.postgresql</groupId><artifactId>postgresql</artifactId></dependency>
<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-test</artifactId><scope>test</scope></dependency>
</dependencies></project>
X
cat > $B/Product.java <<'X'
package com.acme.shop;

import jakarta.persistence.*;

@Entity
public class Product {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  private int stock;
  public int getStock() { return stock; }
  public void setStock(int stock) { this.stock = stock; }
}
X
cat > $B/CheckoutService.java <<'X'
package com.acme.shop;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CheckoutService {
  private final ProductRepository products;
  private final OrderRepository orders;

  public CheckoutService(ProductRepository products, OrderRepository orders) {
    this.products = products;
    this.orders = orders;
  }

  @Transactional
  public Long checkout(Long productId, int quantity) {
    Product p = products.findById(productId).orElseThrow();
    if (p.getStock() < quantity) throw new OutOfStockException(productId);
    p.setStock(p.getStock() - quantity);
    products.save(p);
    return orders.save(new Order(productId, quantity)).getId();
  }
}
X
cat > src/main/resources/db/migration/V1__init.sql <<'X'
create table product (id bigserial primary key, stock int not null);
create table orders (id bigserial primary key, product_id bigint not null, quantity int not null);
X
cat > src/test/java/com/acme/shop/CheckoutServiceTest.java <<'X'
package com.acme.shop;
// One mocked test only: stock 5, order 2, expects 3 left.
class CheckoutServiceTest {}
X
git init -q && git add -A && git -c user.name=t -c user.email=t@example.com commit -qm "Shop"
